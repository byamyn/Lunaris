import { createClient } from "npm:@supabase/supabase-js@2.91.0";
import * as E from "./engine.ts";
import { spawnFor, validateMove } from "./physics.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
  "Cache-Control": "no-store"
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: cors });
const fail = (error: string, status = 400) => json({ ok: false, error }, status);
const cleanName = (value: unknown) =>
  String(value ?? "Player").replace(/[<>]/g, "").trim().slice(0, 14) || "Player";
const cleanCharacterKey = (value: unknown) =>
  value === "lunaris-maid-character" ? "lunaris-maid-character" : "lunaris-original-character";
const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
function randomCode(size: number) {
  const bytes = new Uint8Array(size);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, b => alphabet[b % alphabet.length]).join("");
}
function publicRoom(row: any) {
  const p = row.payload || {};
  return {
    code: p.shortCode || row.code,
    fullCode: row.code,
    hostId: p.hostId,
    members: Array.isArray(p.members) ? p.members.map((m: any) => ({
      id: m.id, name: m.name, seat: m.seat, characterKey: cleanCharacterKey(m.characterKey), status: m.status || "connected"
    })) : [],
    settings: p.settings || {},
    status: p.status || row.room_status
  };
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return fail("method_not_allowed", 405);

  try {
    const url = Deno.env.get("SUPABASE_URL");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY") || Deno.env.get("SUPABASE_PUBLISHABLE_KEY");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const authHeader = req.headers.get("Authorization") || "";
    const token = authHeader.match(/^Bearer\s+(.+)$/i)?.[1];
    if (!url || !anonKey || !serviceKey) return fail("server_configuration_missing", 503);
    if (!token) return fail("authentication_required", 401);

    const authClient = createClient(url, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { Authorization: "Bearer " + token } }
    });
    const { data: authData, error: authError } = await authClient.auth.getUser();
    if (authError || !authData.user || authData.user.is_anonymous) return fail("account_required", 401);
    const user = authData.user;

    const admin = createClient(url, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false }
    });
    // Movement packets (4/s) share this bucket with every other command.
    const { data: allowed, error: limitError } = await admin.rpc("consume_room_command_limit", {
      p_user_id: user.id, p_limit: 100, p_window_ms: 10000, p_bucket: "game"
    });
    if (limitError) throw limitError;
    if (!allowed) return fail("rate_limited", 429);

    const body = await req.json().catch(() => ({}));
    const event = String(body?.event || "");
    const input = body?.payload && typeof body.payload === "object" ? body.payload : {};

    async function readRoom(codeValue: unknown) {
      const code = String(codeValue || "").trim().toUpperCase();
      if (!/^[A-Z0-9]{4}(?:-[A-Z0-9]{3})?$/.test(code)) throw new Error("invalid_room_code");
      let query = admin.from("room_snapshots")
        .select("code,owner_id,payload,version,room_status,phase_deadline");
      query = code.includes("-")
        ? query.eq("code", code)
        : query.filter("payload->>shortCode", "eq", code);
      const { data, error } = await query.maybeSingle();
      if (error) throw error;
      if (!data) throw new Error("room_not_found");
      return data;
    }
    async function saveRoom(row: any, payload: any, eventType: string) {
      const { data, error } = await admin.rpc("commit_room_snapshot", {
        p_code: row.code,
        p_owner_id: String(payload.hostId || row.owner_id || user.id),
        p_expected_version: Number(row.version || 0),
        p_payload: payload,
        p_event_type: eventType,
        p_public_payload: {
          status: payload.status,
          memberCount: Array.isArray(payload.members) ? payload.members.length : 0,
          phase: payload.game?.phase || null
        }
      });
      if (error) throw error;
      if (!data?.[0]?.committed) throw new Error("conflict");
      const { data: updated, error: readError } = await admin.from("room_snapshots")
        .select("code,owner_id,payload,version,room_status,phase_deadline")
        .eq("code", row.code).single();
      if (readError) throw readError;
      return updated;
    }
    async function setPresence(roomCode: string, position?: { x: number; y: number } | null) {
      const values: Record<string, unknown> = {
        user_id: user.id,
        room_code: roomCode,
        expires_at: new Date(Date.now() + 30000).toISOString(),
        updated_at: new Date().toISOString()
      };
      if (position) {
        values.x = position.x;
        values.y = position.y;
        values.position_updated_at = new Date().toISOString();
      }
      const { error } = await admin.from("room_presence").upsert(values, { onConflict: "user_id" });
      if (error) throw error;
    }
    async function gameView(row: any, viewerId: string) {
      const p = row.payload || {};
      const game = p.game;
      if (!game) return { room: publicRoom(row), game: null, self: { userId: viewerId } };
      const { data: positions, error } = await admin.from("room_presence")
        .select("user_id,x,y,position_updated_at")
        .eq("room_code", row.code);
      if (error) throw error;
      const posMap = new Map((positions || []).map((v: any) => [v.user_id, v]));
      const players = (game.players || []).map((v: any) => {
        const pos: any = posMap.get(v.userId);
        const spawn = spawnFor(v.seat);
        return {
          userId: v.userId, name: v.isBot ? v.name + " · بوت" : v.name, seat: v.seat, characterKey: cleanCharacterKey(v.characterKey), alive: v.alive !== false, isBot: !!v.isBot,
          x: pos?.x ?? spawn.x, y: pos?.y ?? spawn.y,
          moving: false
        };
      });
      const mine = (game.players || []).find((v: any) => v.userId === viewerId);
      const myRole = mine?.role;
      return {
        room: publicRoom(row),
        game: {
          phase: game.phase, day: game.day, deadline: game.deadline, lastResult: game.lastResult || null,
          turnIndex: Number(game.turnIndex || 0), turnRole: E.turnRoleOf(game), winner: game.winner || null,
          revoteCandidates: game.revote ? E.voteCandidates(game) : null,
          players, status: game.status || "active",
          chat: Array.isArray(game.chat) ? game.chat.slice(-80) : [],
          events: Array.isArray(game.events) ? game.events.slice(-30).map((entry: any) => ({
            type: String(entry.type || ""), at: Number(entry.at) || 0,
            day: Number(entry.day || game.day || 1),
            eliminatedId: entry.eliminatedId || null,
            killed: Array.isArray(entry.killed) ? entry.killed : [],
            candidates: Array.isArray(entry.candidates) ? entry.candidates : [],
            userId: entry.userId || null
          })) : [],
          voteBreakdown: game.phase === "result" || game.phase === "end"
            ? (p.settings?.publicVotes ? (game.lastVoteBreakdown || []) : null)
            : null
        },
        self: mine ? {
          userId: viewerId, role: myRole, alive: mine.alive !== false,
          wolfTeam: myRole === "wolf"
            ? (game.players || []).filter((v: any) => v.role === "wolf").map((v: any) => v.userId)
            : [],
          seerResult: game.seerResults?.[viewerId] || null,
          // private information each night role needs to decide
          witch: myRole === "witch" ? E.witchStatus(game) : null,
          lastGuardianTarget: myRole === "guardian" ? (game.lastGuardianTarget || null) : null
        } : { userId: viewerId }
      };
    }
    async function publish(row: any) {
      const members = Array.isArray(row.payload?.members) ? row.payload.members : [];
      await Promise.all(members.map(async (member: any) => {
        const view = await gameView(row, member.id);
        const channel = admin.channel("user:" + member.id, { config: { private: true } });
        try {
          await channel.send({
            type: "broadcast", event: "lunaris-state", payload: view
          });
        } finally {
          await admin.removeChannel(channel);
        }
      }));
    }
    /* Persist the match once it ends. The RPC is idempotent (unique room_code + started_at);
       matches with fewer than 6 human players (bot-filled rooms) are not counted. */
    async function recordIfFinished(before: any, after: any) {
      const game = after?.payload?.game;
      if (!game || game.phase !== "end" || before?.phase === "end") return;
      const record = E.matchRecord(game, after.code);
      if (!record.eligible) return;
      const { eligible: _skip, ...args } = record;
      const { error } = await admin.rpc("record_lunaris_match", args);
      if (error) console.error("record_lunaris_match failed:", error.message);
    }
    /* Commit a new game state: save, record a finished match, broadcast, reply with the caller's view. */
    async function commitGame(row: any, game: any, eventType: string, extra: Record<string, unknown> = {}) {
      const status = game.phase === "end" ? "FINISHED" : "PLAYING";
      const updated = await saveRoom(row, { ...row.payload, ...extra, status, game }, eventType);
      await recordIfFinished(row.payload?.game, updated);
      await publish(updated);
      return json({ ok: true, ...(await gameView(updated, user.id)) });
    }
    /* Let a phase end early once every living human has acted. */
    const settle = (game: any, settings: any, now: number) => {
      let current = game;
      for (let i = 0; i < 3 && E.readyToAdvance(current); i++) current = E.advance(current, settings, now);
      return current;
    };
    async function loadGame(codeValue: unknown) {
      const row = await readRoom(codeValue);
      const game = row.payload?.game;
      return { row, game, settings: row.payload?.settings || {} };
    }
    const reject = (result: any) => fail(result.error, result.status || 400);

    if (event === "list") {
      const { data, error } = await admin.from("room_snapshots")
        .select("code,payload,room_status,updated_at")
        .eq("room_status", "LOBBY")
        .order("updated_at", { ascending: false }).limit(50);
      if (error) throw error;
      const rooms = (data || []).filter((row: any) => row.payload?.settings?.public === true)
        .filter((row: any) => (row.payload?.members || []).length < Number(row.payload?.settings?.playerCount || 18))
        .slice(0, 5).map((row: any) => ({
          code: row.payload.shortCode || row.code.slice(0, 4),
          hostName: (row.payload.members || []).find((m: any) => m.id === row.payload.hostId)?.name || "لاعب",
          playerCount: (row.payload.members || []).length,
          maxPlayers: Number(row.payload.settings?.playerCount || 18)
        }));
      return json({ ok: true, rooms });
    }

    if (event === "create") {
      const shortCode = String(input.code || "").trim().toUpperCase();
      if (!/^[A-Z0-9]{4}$/.test(shortCode)) return fail("invalid_room_code");
      const playerCount = Number(input.playerCount || 8);
      if (!Number.isInteger(playerCount) || playerCount < 6 || playerCount > 18) return fail("invalid_player_count");
      const { data: existing, error: existingError } = await admin.from("room_snapshots")
        .select("code").filter("payload->>shortCode", "eq", shortCode).maybeSingle();
      if (existingError) throw existingError;
      if (existing) return fail("room_code_taken", 409);
      const fullCode = shortCode + "-" + randomCode(3);
      const payload = {
        code: fullCode, shortCode, hostId: user.id, status: "LOBBY",
        createdAt: new Date().toISOString(),
        settings: {
          discussionSec: Math.max(30, Math.min(300, Number(input.discussionSec) || 120)),
          voteSec: Math.max(15, Math.min(120, Number(input.voteSec) || 45)),
          publicVotes: !!input.publicVotes,
          revealRoles: !!input.revealRoles,
          public: !!input.public,
          fillBots: !!input.fillBots,
          playerCount
        },
        members: [{ id: user.id, name: cleanName(input.name), seat: 1, characterKey: cleanCharacterKey(input.characterKey), status: "connected" }],
        chat: [], game: null
      };
      const row = await saveRoom({ code: fullCode, owner_id: user.id, version: 0 }, payload, "room_created");
      await setPresence(fullCode);
      const view = await gameView(row, user.id);
      await publish(row);
      return json({ ok: true, code: shortCode, room: view.room });
    }

    if (event === "join") {
      const row = await readRoom(input.code);
      const payload = row.payload || {};
      if (payload.status !== "LOBBY" || row.room_status !== "LOBBY") return fail("room_not_open", 409);
      const members = Array.isArray(payload.members) ? [...payload.members] : [];
      if (members.some((m: any) => m.id === user.id)) {
        await setPresence(row.code);
        const view = await gameView(row, user.id);
        return json({ ok: true, code: view.room.code, room: view.room });
      }
      const max = Number(payload.settings?.playerCount || 18);
      if (members.length >= max) return fail("room_full", 409);
      const seat = Math.max(0, ...members.map((m: any) => Number(m.seat) || 0)) + 1;
      members.push({ id: user.id, name: cleanName(input.name), seat, characterKey: cleanCharacterKey(input.characterKey), status: "connected" });
      const updated = await saveRoom(row, { ...payload, members }, "player_joined");
      await setPresence(row.code);
      await publish(updated);
      return json({ ok: true, code: updated.payload.shortCode || updated.code.slice(0, 4), room: publicRoom(updated) });
    }

    if (event === "resume") {
      const { data: presence, error } = await admin.from("room_presence")
        .select("room_code,expires_at").eq("user_id", user.id).maybeSingle();
      if (error) throw error;
      if (!presence) throw new Error("room_not_found");
      const row = await readRoom(presence.room_code);
      if (!(row.payload?.members || []).some((m: any) => m.id === user.id)) throw new Error("room_not_found");
      await setPresence(row.code);
      const view = await gameView(row, user.id);
      await publish(row);
      return json({ ok: true, code: view.room.code, ...view });
    }

    if (event === "leave") {
      const { data: presence, error } = await admin.from("room_presence")
        .select("room_code").eq("user_id", user.id).maybeSingle();
      if (error) throw error;
      if (!presence) return json({ ok: true });
      const row = await readRoom(presence.room_code);
      const payload = row.payload || {};
      const members = (payload.members || []).filter((m: any) => m.id !== user.id);
      const hostId = payload.hostId === user.id ? (members[0]?.id || null) : payload.hostId;
      const game = payload.game ? E.markDeparted(payload.game, user.id, Date.now()) : null;
      const status = members.length ? (game?.phase === "end" ? "FINISHED" : payload.status) : "FINISHED";
      const updated = await saveRoom(row, { ...payload, members, hostId, status, game }, "player_left");
      const { error: presenceError } = await admin.from("room_presence").delete().eq("user_id", user.id);
      if (presenceError) throw presenceError;
      await recordIfFinished(payload.game, updated);
      await publish(updated);
      return json({ ok: true });
    }

    if (event === "heartbeat") {
      const { data: presence, error } = await admin.from("room_presence")
        .select("room_code").eq("user_id", user.id).maybeSingle();
      if (error) throw error;
      if (!presence) return fail("room_not_found", 404);
      await setPresence(presence.room_code);
      return json({ ok: true, code: presence.room_code });
    }

    if (event === "state") {
      const row = await readRoom(input.code);
      if (!(row.payload?.members || []).some((m: any) => m.id === user.id)) return fail("not_a_room_member", 403);
      return json({ ok: true, ...(await gameView(row, user.id)) });
    }

    if (event === "chat") {
      const { row, game } = await loadGame(input.code);
      if (!game || game.phase !== "talk") return fail("chat_closed", 409);
      if (Date.now() >= Number(game.deadline || 0)) return fail("chat_closed", 409);
      const player = (game.players || []).find((v: any) => v.userId === user.id);
      if (!player) return fail("not_a_room_member", 403);
      if (player.alive === false) return fail("player_eliminated", 403);
      const message = String(input.message || "").replace(/[<>]/g, "").trim().slice(0, 140);
      if (!message) return fail("empty_message");
      const chat = [...(game.chat || []), {
        id: crypto.randomUUID(), userId: user.id, name: player.name, message, at: Date.now()
      }].slice(-80);
      const updated = await saveRoom(row, { ...row.payload, game: { ...game, chat } }, "chat_message");
      await publish(updated);
      return json({ ok: true, ...(await gameView(updated, user.id)) });
    }

    if (event === "vote") {
      const { row, game, settings } = await loadGame(input.code);
      if (!game) return fail("voting_not_open", 409);
      const now = Date.now();
      const targetId = input.targetUserId == null ? null : String(input.targetUserId);
      const result: any = E.castVote(game, user.id, targetId, now);
      if (!result.ok) return reject(result);
      return commitGame(row, settle(result.game, settings, now), "player_voted");
    }

    if (event === "night-action") {
      const { row, game, settings } = await loadGame(input.code);
      if (!game) return fail("night_turn_not_open", 409);
      const now = Date.now();
      const result: any = E.applyNightAction(game, user.id, input, now);
      if (!result.ok) return reject(result);
      return commitGame(row, settle(result.game, settings, now), "night_action");
    }

    if (event === "hunter-action") {
      const { row, game, settings } = await loadGame(input.code);
      if (!game) return fail("hunter_action_not_available", 409);
      const result: any = E.applyHunterAction(game, user.id, String(input.targetUserId || ""), settings, Date.now());
      if (!result.ok) return reject(result);
      return commitGame(row, result.game, "hunter_shot");
    }

    if (event === "tick") {
      const { row, game, settings } = await loadGame(input.code);
      if (!game) return fail("game_not_started", 409);
      if (!(row.payload?.members || []).some((m: any) => m.id === user.id)) return fail("not_a_room_member", 403);
      const now = Date.now();
      if (now < Number(game.deadline || 0) || game.phase === "end") return json({ ok: true, ...(await gameView(row, user.id)) });
      return commitGame(row, settle(E.advance(game, settings, now), settings, now), "phase_advanced");
    }

    if (event === "move") {
      const { row, game } = await loadGame(input.code);
      if (!game) return fail("game_not_started", 409);
      const player = (game.players || []).find((v: any) => v.userId === user.id);
      if (!player) return fail("not_a_room_member", 403);
      if (player.alive === false) return fail("player_eliminated", 403);
      if (game.phase !== "day") return fail("movement_closed", 409);
      const x = Number(input.x), y = Number(input.y);
      const { data: current, error: positionError } = await admin.from("room_presence")
        .select("x,y,position_updated_at,move_credit")
        .eq("user_id", user.id).eq("room_code", row.code).maybeSingle();
      if (positionError) throw positionError;
      if (!current || current.x === null || current.y === null) return fail("position_not_initialized", 409);
      const previousAt = current.position_updated_at ? Date.parse(current.position_updated_at) : Date.now() - 400;
      const verdict: any = validateMove({ x: Number(current.x), y: Number(current.y) }, { x, y }, Date.now() - previousAt, Number(current.move_credit ?? undefined));
      if (!verdict.ok) {
        // Reply with the authoritative position so the client can snap back (reconciliation).
        return json({ ok: false, error: verdict.error, x: Number(current.x), y: Number(current.y) }, verdict.error === "move_too_fast" ? 429 : 409);
      }
      const updatedAt = new Date().toISOString();
      const { error: updateError } = await admin.from("room_presence").update({
        x, y, position_updated_at: updatedAt, move_credit: verdict.credit,
        expires_at: new Date(Date.now() + 30000).toISOString(),
        updated_at: updatedAt
      }).eq("user_id", user.id).eq("room_code", row.code);
      if (updateError) throw updateError;
      const channel = admin.channel("room:" + row.code, { config: { private: true } });
      try {
        await channel.send({
          type: "broadcast", event: "lunaris-position",
          payload: {
            userId: user.id, x, y,
            dx: Number(input.dx) || 0, dy: Number(input.dy) || 0,
            moving: !!input.moving, at: Date.now()
          }
        });
      } finally {
        await admin.removeChannel(channel);
      }
      return json({ ok: true, x, y, at: Date.now() });
    }

    if (event === "start") {
      const presence = await admin.from("room_presence").select("room_code")
        .eq("user_id", user.id).maybeSingle();
      if (presence.error) throw presence.error;
      if (!presence.data) return fail("room_not_found", 404);
      const row = await readRoom(presence.data.room_code);
      const payload = row.payload || {};
      if (payload.hostId !== user.id) return fail("host_only", 403);
      if (payload.game) return fail("game_already_started", 409);
      const members = [...(payload.members || [])].sort((a: any, b: any) => a.seat - b.seat);
      const targetCount = Number(payload.settings?.playerCount || 8);
      if (payload.settings?.fillBots === true) {
        const botNames = ["ليث", "سُهى", "آدم", "جود", "نادر", "ريم", "يزن", "تالا", "سليم", "ميرا", "رامي", "لارا", "كنان", "نور", "مالك", "ديمة", "هتان"];
        let botIndex = 0;
        while (members.length < targetCount) {
          const seat = Math.max(0, ...members.map((member: any) => Number(member.seat) || 0)) + 1;
          members.push({
            id: "bot-" + crypto.randomUUID(),
            name: botNames[botIndex % botNames.length],
            characterKey: botIndex % 2 === 0 ? "lunaris-original-character" : "lunaris-maid-character",
            seat, isBot: true, status: "bot"
          });
          botIndex++;
        }
      }
      if (members.length < 6) return fail("not_enough_players", 409);
      const game = E.createGame(members.map((m: any) => ({ ...m, characterKey: cleanCharacterKey(m.characterKey) })), Date.now());
      const updated = await saveRoom(row, { ...payload, status: "PLAYING", game }, "game_started");
      await Promise.all(game.players.filter((player: any) => !player.isBot).map(async (player: any) => {
        const p = spawnFor(player.seat);
        const { error } = await admin.from("room_presence").upsert({
          user_id: player.userId, room_code: row.code, x: p.x, y: p.y,
          expires_at: new Date(Date.now() + 30000).toISOString(),
          position_updated_at: new Date().toISOString(), updated_at: new Date().toISOString()
        }, { onConflict: "user_id" });
        if (error) throw error;
      }));
      await publish(updated);
      return json({ ok: true, ...(await gameView(updated, user.id)) });
    }

    return fail("unknown_event");
  } catch (error) {
    const message = error instanceof Error ? error.message : "request_failed";
    const known = new Set([
      "invalid_room_code", "room_not_found", "conflict", "room_not_open",
      "room_full", "host_only", "game_already_started", "not_enough_players",
      "not_a_room_member"
    ]);
    if (!known.has(message)) console.error("lunaris-game error:", message);
    return fail(message, message === "room_not_found" ? 404 : message === "not_a_room_member" || message === "host_only" ? 403 : message === "conflict" || message === "room_not_open" || message === "room_full" || message === "game_already_started" || message === "not_enough_players" ? 409 : known.has(message) ? 400 : 500);
  }
});
