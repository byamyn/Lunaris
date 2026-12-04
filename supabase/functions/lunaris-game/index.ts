import { createClient } from "npm:@supabase/supabase-js@2.91.0";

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
function shuffle<T>(items: T[]): T[] {
  for (let i = items.length - 1; i > 0; i--) {
    const bytes = new Uint32Array(1);
    crypto.getRandomValues(bytes);
    const j = bytes[0] % (i + 1);
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}
function roleSet(count: number) {
  const wolves = count <= 6 ? 1 : count <= 11 ? 2 : count <= 15 ? 3 : 4;
  const roles = Array.from({ length: wolves }, () => "wolf");
  roles.push("guardian", "seer");
  if (count >= 8) roles.push("witch");
  if (count >= 9) roles.push("hunter");
  while (roles.length < count) roles.push("villager");
  return shuffle(roles);
}
function spawn(seat: number) {
  const angle = -Math.PI / 2 + (seat - 1) * Math.PI / 9;
  return {
    x: Math.round(892 + Math.cos(angle) * 132),
    y: Math.round(450 + Math.sin(angle) * 106)
  };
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
    const { data: allowed, error: limitError } = await admin.rpc("consume_room_command_limit", {
      p_user_id: user.id, p_limit: 60, p_window_ms: 10000, p_bucket: "game"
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
    async function setPresence(roomCode: string, position?: {x:number;y:number} | null) {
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
        return {
          userId: v.userId, name: v.isBot ? v.name + " · بوت" : v.name, seat: v.seat, characterKey: cleanCharacterKey(v.characterKey), alive: v.alive !== false, isBot: !!v.isBot,
          x: pos?.x ?? spawn(v.seat).x, y: pos?.y ?? spawn(v.seat).y,
          moving: false
        };
      });
      const mine = (game.players || []).find((v: any) => v.userId === viewerId);
      return {
        room: publicRoom(row),
        game: {
          phase: game.phase, day: game.day, deadline: game.deadline, lastResult: game.lastResult || null, turnIndex: Number(game.turnIndex || 0), turnRole: game.phase === "hunter" ? "hunter" : (["guardian", "wolf", "witch", "seer"][Number(game.turnIndex || 0)] || null), winner: game.winner || null,
          players, status: game.status || "active",
          chat: Array.isArray(game.chat) ? game.chat.slice(-80) : [],
          events: Array.isArray(game.events) ? game.events.slice(-30).map((entry: any) => ({
            type: String(entry.type || ""), at: Number(entry.at) || 0,
            day: Number(entry.day || game.day || 1),
            eliminatedId: entry.eliminatedId || null,
            killed: Array.isArray(entry.killed) ? entry.killed : [],
            userId: entry.userId || null
          })) : [],
          voteBreakdown: game.phase === "result" || game.phase === "end"
            ? (p.settings?.publicVotes ? (game.lastVoteBreakdown || []) : null)
            : null
        },
        self: mine ? {
          userId: viewerId, role: mine.role, alive: mine.alive !== false,
          wolfTeam: mine.role === "wolf"
            ? (game.players || []).filter((v: any) => v.role === "wolf").map((v: any) => v.userId)
            : [],
          seerResult: game.seerResults?.[viewerId] || null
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
      const suffix = randomCode(3);
      const fullCode = shortCode + "-" + suffix;
      const now = new Date().toISOString();
      const payload = {
        code: fullCode, shortCode, hostId: user.id, status: "LOBBY",
        createdAt: now,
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
      let game = payload.game || null;

      if (game && Array.isArray(game.players)) {
        const departed = game.players.find((player: any) => player.userId === user.id);
        if (departed && departed.alive !== false) {
          const now = Date.now();
          const players = game.players.map((player: any) =>
            player.userId === user.id ? { ...player, alive: false, disconnected: true } : player
          );
          const events = [...(game.events || []), {
            type: "player_left", userId: user.id, at: now
          }];
          game = { ...game, players, events };

          if (game.phase === "hunter" && game.pendingHunterId === user.id) {
            if (game.resumePhase === "night_complete") {
              game = {
                ...game, phase: "day", day: Number(game.day || 1) + 1,
                turnIndex: 0, votes: {}, nightActions: {},
                pendingHunterId: null, deadline: now + 75000
              };
            } else {
              game = {
                ...game, phase: game.resumePhase || "result",
                pendingHunterId: null, deadline: now + 4000
              };
            }
          }

          const alive = players.filter((player: any) => player.alive !== false);
          const wolves = alive.filter((player: any) => player.role === "wolf").length;
          if (wolves === 0 || wolves >= alive.length - wolves) {
            game = {
              ...game, phase: "end", status: "finished",
              deadline: Number.MAX_SAFE_INTEGER,
              winner: wolves === 0 ? "villagers" : "wolves"
            };
          }
        }
      }

      const status = members.length
        ? (game?.phase === "end" ? "FINISHED" : payload.status)
        : "FINISHED";
      const updated = await saveRoom(row, { ...payload, members, hostId, status, game }, "player_left");
      const { error: presenceError } = await admin.from("room_presence").delete().eq("user_id", user.id);
      if (presenceError) throw presenceError;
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
      const row = await readRoom(input.code);
      const payload = row.payload || {};
      const game = payload.game;
      if (!game || game.phase !== "talk") return fail("chat_closed", 409);
      const player = (game.players || []).find((v: any) => v.userId === user.id);
      if (!player) return fail("not_a_room_member", 403);
      if (player.alive === false) return fail("player_eliminated", 403);
      const message = String(input.message || "").replace(/[<>]/g, "").trim().slice(0, 140);
      if (!message) return fail("empty_message");
      const chat = [...(game.chat || []), {
        id: crypto.randomUUID(), userId: user.id, name: player.name,
        message, at: Date.now()
      }].slice(-80);
      const updated = await saveRoom(row, { ...payload, game: { ...game, chat } }, "chat_message");
      await publish(updated);
      return json({ ok: true, ...(await gameView(updated, user.id)) });
    }

    if (event === "vote") {
      const row = await readRoom(input.code);
      const payload = row.payload || {};
      const game = payload.game;
      if (!game || game.phase !== "vote") return fail("voting_not_open", 409);
      const voter = (game.players || []).find((v: any) => v.userId === user.id);
      if (!voter) return fail("not_a_room_member", 403);
      if (voter.alive === false) return fail("player_eliminated", 403);
      const targetId = input.targetUserId == null ? null : String(input.targetUserId);
      if (targetId === user.id) return fail("cannot_vote_self");
      if (targetId && !(game.players || []).some((v: any) => v.userId === targetId && v.alive !== false)) {
        return fail("invalid_vote_target");
      }
      const votes = { ...(game.votes || {}) };
      if (Object.prototype.hasOwnProperty.call(votes, user.id)) return fail("vote_already_cast", 409);
      votes[user.id] = targetId;
      const updated = await saveRoom(row, { ...payload, game: { ...game, votes } }, "player_voted");
      await publish(updated);
      return json({ ok: true, ...(await gameView(updated, user.id)) });
    }

    if (event === "night-action") {
      const row = await readRoom(input.code);
      const payload = row.payload || {};
      const game = payload.game;
      if (!game || game.phase !== "turn") return fail("night_turn_not_open", 409);
      if (Date.now() >= Number(game.deadline || 0)) return fail("night_turn_expired", 409);
      const actor = (game.players || []).find((p: any) => p.userId === user.id);
      if (!actor) return fail("not_a_room_member", 403);
      if (actor.alive === false) return fail("player_eliminated", 403);
      const turnRole = ["guardian", "wolf", "witch", "seer"][Number(game.turnIndex || 0)];
      if (!turnRole || actor.role !== turnRole) return fail("not_your_night_turn", 403);
      const actions = { ...(game.nightActions || {}) };
      if (turnRole !== "wolf" && actions[turnRole] !== undefined) return fail("night_action_already_set", 409);
      const action = String(input.action || "");
      const targetId = input.targetUserId == null ? null : String(input.targetUserId);
      const target = targetId ? (game.players || []).find((p: any) => p.userId === targetId && p.alive !== false) : null;
      if (targetId && !target) return fail("invalid_action_target");
      if (turnRole === "guardian") {
        if (action !== "protect" || !target || targetId === user.id || targetId === game.lastGuardianTarget) return fail("invalid_guardian_action");
        actions.guardianTarget = targetId;
      } else if (turnRole === "wolf") {
        if (action !== "kill" || !target || target.role === "wolf") return fail("invalid_wolf_action");
        const wolfVotes = { ...(actions.wolfVotes || {}) };
        if (Object.prototype.hasOwnProperty.call(wolfVotes, user.id)) return fail("night_action_already_set", 409);
        wolfVotes[user.id] = targetId;
        actions.wolfVotes = wolfVotes;
      } else if (turnRole === "witch") {
        if (action === "heal") {
          if (!actions.wolfTarget || actions.witchHealed || game.witchHealUsed) return fail("heal_unavailable");
          actions.witchHealed = true;
          actions.witchHealUsed = true;
        } else if (action === "poison") {
          if (!target || game.witchPoisonUsed) return fail("poison_unavailable");
          actions.witchPoisonTarget = targetId;
          actions.witchPoisonUsed = true;
        } else if (action !== "skip") return fail("invalid_witch_action");
      } else if (turnRole === "seer") {
        if (action !== "inspect" || !target || targetId === user.id) return fail("invalid_seer_action");
        if (turnRole !== "wolf") actions[turnRole] = { action, targetId, by: user.id };
        const seerResults = { ...(game.seerResults || {}) };
        seerResults[user.id] = { targetUserId: targetId, result: target.role === "wolf" ? "wolf" : "safe", day: game.day };
        const updatedGame = { ...game, nightActions: actions, seerResults };
        const updated = await saveRoom(row, { ...payload, game: updatedGame }, "night_action");
        await publish(updated);
        return json({ ok: true, ...(await gameView(updated, user.id)) });
      }
      actions[turnRole] = { action, targetId, by: user.id };
      const updatedGame = {
        ...game, nightActions: actions,
        ...(turnRole === "guardian" ? { lastGuardianTarget: targetId } : {}),
        ...(turnRole === "witch" && action === "heal" ? { witchHealUsed: true } : {}),
        ...(turnRole === "witch" && action === "poison" ? { witchPoisonUsed: true } : {})
      };
      const updated = await saveRoom(row, { ...payload, game: updatedGame }, "night_action");
      await publish(updated);
      return json({ ok: true, ...(await gameView(updated, user.id)) });
    }

    if (event === "hunter-action") {
      const row = await readRoom(input.code);
      const payload = row.payload || {};
      const game = payload.game;
      if (!game || game.phase !== "hunter" || game.pendingHunterId !== user.id) return fail("hunter_action_not_available", 409);
      if (Date.now() >= Number(game.deadline || 0)) return fail("hunter_turn_expired", 409);
      const targetId = String(input.targetUserId || "");
      const target = (game.players || []).find((p: any) => p.userId === targetId && p.alive !== false);
      if (!target || targetId === user.id) return fail("invalid_hunter_target");
      const players = (game.players || []).map((p: any) =>
        p.userId === user.id ? { ...p, hunterShot: true } :
        p.userId === targetId ? { ...p, alive: false } : p
      );
      const alive = players.filter((p: any) => p.alive !== false);
      const wolves = alive.filter((p: any) => p.role === "wolf").length;
      const nextGame: any = {
        ...game, players, pendingHunterId: null,
        lastResult: {
          ...(game.lastResult || {}), hunterId: user.id, hunterTargetId: targetId,
          ...(payload.settings?.revealRoles ? { hunterTargetRole: target.role } : {})
        }
      };
      if (wolves === 0 || wolves >= alive.length - wolves) {
        nextGame.phase = "end";
        nextGame.status = "finished";
        nextGame.winner = wolves === 0 ? "villagers" : "wolves";
        nextGame.deadline = Number.MAX_SAFE_INTEGER;
      } else if (game.resumePhase === "night_complete") {
        nextGame.phase = "day";
        nextGame.day = Number(game.day || 1) + 1;
        nextGame.turnIndex = 0;
        nextGame.votes = {};
        nextGame.nightActions = {};
        nextGame.deadline = Date.now() + 75000;
      } else {
        nextGame.phase = "result";
        nextGame.deadline = Date.now() + 4000;
      }
      delete nextGame.resumePhase;
      const updated = await saveRoom(row, { ...payload, status: nextGame.phase === "end" ? "FINISHED" : "PLAYING", game: nextGame }, "hunter_shot");
      await publish(updated);
      return json({ ok: true, ...(await gameView(updated, user.id)) });
    }

    if (event === "tick") {
      const row = await readRoom(input.code);
      const payload = row.payload || {};
      const game = payload.game;
      if (!game) return fail("game_not_started", 409);
      if (!(payload.members || []).some((m: any) => m.id === user.id)) return fail("not_a_room_member", 403);
      if (Date.now() < Number(game.deadline || 0)) return json({ ok: true, ...(await gameView(row, user.id)) });

      if (game.phase === "hunter") {
        const nextGame: any = { ...game, pendingHunterId: null };
        if (game.resumePhase === "night_complete") {
          nextGame.phase = "day"; nextGame.day = Number(game.day || 1) + 1;
          nextGame.turnIndex = 0; nextGame.votes = {}; nextGame.nightActions = {};
          nextGame.deadline = Date.now() + 75000;
        } else { nextGame.phase = "result"; nextGame.deadline = Date.now() + 4000; }
        delete nextGame.resumePhase;
        const updated = await saveRoom(row, { ...payload, status: "PLAYING", game: nextGame }, "hunter_timeout");
        await publish(updated);
        return json({ ok: true, ...(await gameView(updated, user.id)) });
      }

      const now = Date.now();
      const nextGame = { ...game, events: [...(game.events || [])] };
      const duration = (seconds: number) => now + seconds * 1000;
      if (game.phase === "day") {
        nextGame.phase = "talk";
        nextGame.chat = [];
        nextGame.deadline = duration(Math.max(30, Math.min(300, Number(payload.settings?.discussionSec) || 120)));
      } else if (game.phase === "talk") {
        nextGame.phase = "vote";
        nextGame.votes = {};
        nextGame.deadline = duration(Math.max(15, Math.min(120, Number(payload.settings?.voteSec) || 45)));
      } else if (game.phase === "vote") {
        const alive = (game.players || []).filter((p: any) => p.alive !== false);
        const botVotes = { ...(game.votes || {}) };
        for (const bot of alive.filter((p: any) => p.isBot && !Object.prototype.hasOwnProperty.call(botVotes, p.userId))) {
          const candidates = alive.filter((p: any) => p.userId !== bot.userId && (bot.role !== "wolf" || p.role !== "wolf"));
          if (candidates.length) botVotes[bot.userId] = candidates[Math.floor(Math.random() * candidates.length)].userId;
        }
        nextGame.votes = botVotes;
        const counts: Record<string, number> = {};
        for (const player of alive) {
          const target = botVotes[player.userId];
          if (target && target !== player.userId && alive.some((p: any) => p.userId === target)) {
            counts[target] = (counts[target] || 0) + 1;
          }
        }
        const ranked = Object.entries(counts).sort((a, b) => b[1] - a[1]);
        const tied = ranked.length > 1 && ranked[0][1] === ranked[1][1];
        const eliminatedId = ranked.length && !tied ? ranked[0][0] : null;
        const players = (game.players || []).map((p: any) =>
          eliminatedId && p.userId === eliminatedId ? { ...p, alive: false } : p
        );
        nextGame.players = players;
        nextGame.phase = "result";
        nextGame.deadline = duration(4);
        nextGame.events.push({ type: "vote_result", eliminatedId, at: now });
        nextGame.lastResult = {
          type: "vote", eliminatedId, day: game.day, at: now,
          ...(payload.settings?.revealRoles && eliminatedId
            ? { revealedRole: players.find((p: any) => p.userId === eliminatedId)?.role || null }
            : {})
        };
        nextGame.lastVoteBreakdown = (game.players || []).map((player: any) => ({
          voterId: player.userId, voterName: player.name,
          targetId: botVotes[player.userId] || null,
          targetName: (game.players || []).find((target: any) => target.userId === botVotes[player.userId])?.name || null
        }));
        const aliveAfter = players.filter((p: any) => p.alive !== false);
        const wolves = aliveAfter.filter((p: any) => p.role === "wolf").length;
        if (wolves === 0 || wolves >= aliveAfter.length - wolves) {
          nextGame.phase = "end";
          nextGame.status = "finished";
          nextGame.deadline = Number.MAX_SAFE_INTEGER;
          nextGame.winner = wolves === 0 ? "villagers" : "wolves";
        } else if (eliminatedId && players.find((p: any) => p.userId === eliminatedId)?.role === "hunter") {
          nextGame.phase = "hunter";
          nextGame.pendingHunterId = eliminatedId;
          nextGame.resumePhase = "result";
          nextGame.deadline = duration(15);
        }
      } else if (game.phase === "result") {
        nextGame.phase = "black";
        nextGame.deadline = duration(5);
      } else if (game.phase === "black") {
        nextGame.phase = "turn";
        nextGame.turnIndex = 0;
        nextGame.deadline = duration(15);
      } else if (game.phase === "turn") {
        const actions = { ...(game.nightActions || {}) };
        const turnRole = ["guardian", "wolf", "witch", "seer"][Number(game.turnIndex || 0)];
        const alivePlayers = (game.players || []).filter((p: any) => p.alive !== false);
        const pickTarget = (candidates: any[]) => candidates.length ? candidates[Math.floor(Math.random() * candidates.length)] : null;
        for (const bot of alivePlayers.filter((p: any) => p.isBot && p.role === turnRole)) {
          const candidates = alivePlayers.filter((p: any) => p.userId !== bot.userId);
          if (turnRole === "guardian" && !actions.guardianTarget) {
            const target = pickTarget(candidates.filter((p: any) => p.userId !== game.lastGuardianTarget));
            if (target) actions.guardianTarget = target.userId;
          } else if (turnRole === "wolf") {
            const wolfVotes = { ...(actions.wolfVotes || {}) };
            if (!Object.prototype.hasOwnProperty.call(wolfVotes, bot.userId)) {
              const target = pickTarget(candidates.filter((p: any) => p.role !== "wolf"));
              if (target) wolfVotes[bot.userId] = target.userId;
            }
            actions.wolfVotes = wolfVotes;
          } else if (turnRole === "witch" && !actions.witch) {
            if (actions.wolfTarget && !actions.witchHealed && !game.witchHealUsed && Math.random() < 0.7) {
              actions.witchHealed = true;
              actions.witchHealUsed = true;
              actions.witch = { action: "heal", targetId: null, by: bot.userId };
            } else {
              actions.witch = { action: "skip", targetId: null, by: bot.userId };
            }
          } else if (turnRole === "seer" && !actions.seer) {
            const target = pickTarget(candidates);
            if (target) actions.seer = { action: "inspect", targetId: target.userId, by: bot.userId };
          }
        }
        nextGame.nightActions = actions;
        if (Number(game.turnIndex || 0) === 1) {
          const wolfVotes = actions.wolfVotes || {};
          const counts: Record<string, number> = {};
          Object.values(wolfVotes).forEach((target: any) => {
            if (target) counts[String(target)] = (counts[String(target)] || 0) + 1;
          });
          const ranked = Object.entries(counts).sort((a, b) => b[1] - a[1]);
          nextGame.nightActions = {
            ...actions,
            wolfTarget: ranked.length && (ranked.length === 1 || ranked[0][1] > ranked[1][1]) ? ranked[0][0] : null
          };
        }
        let nextIndex = Number(game.turnIndex || 0) + 1;
        while (nextIndex < 4) {
          const nextRole = ["guardian", "wolf", "witch", "seer"][nextIndex];
          if ((game.players || []).some((p: any) => p.alive !== false && p.role === nextRole)) break;
          nextIndex++;
        }
        if (nextIndex < 4) {
          nextGame.turnIndex = nextIndex;
          nextGame.deadline = duration(15);
        } else {
          const resolvedActions = nextGame.nightActions || game.nightActions || {};
          const killed = new Set<string>();
          if (resolvedActions.wolfTarget && resolvedActions.wolfTarget !== resolvedActions.guardianTarget && !resolvedActions.witchHealed) killed.add(resolvedActions.wolfTarget);
          if (resolvedActions.witchPoisonTarget) killed.add(resolvedActions.witchPoisonTarget);
          nextGame.players = (game.players || []).map((p: any) =>
            killed.has(p.userId) ? { ...p, alive: false } : p
          );
          nextGame.events.push({ type: "night_result", killed: [...killed], at: now });
          nextGame.lastResult = {
            type: "night", killed: [...killed], day: game.day, at: now,
            ...(payload.settings?.revealRoles
              ? { revealedRoles: nextGame.players.filter((p: any) => killed.has(p.userId)).map((p: any) => ({ userId: p.userId, role: p.role })) }
              : {})
          };
          const aliveAfterNight = nextGame.players.filter((p: any) => p.alive !== false);
          const wolvesAfterNight = aliveAfterNight.filter((p: any) => p.role === "wolf").length;
          if (wolvesAfterNight === 0 || wolvesAfterNight >= aliveAfterNight.length - wolvesAfterNight) {
            nextGame.phase = "end";
            nextGame.status = "finished";
            nextGame.deadline = Number.MAX_SAFE_INTEGER;
            nextGame.winner = wolvesAfterNight === 0 ? "villagers" : "wolves";
          } else {
            const fallenHunter = nextGame.players.find((p: any) => killed.has(p.userId) && p.role === "hunter" && !p.hunterShot);
            if (fallenHunter && aliveAfterNight.length) {
              nextGame.phase = "hunter";
              nextGame.pendingHunterId = fallenHunter.userId;
              nextGame.resumePhase = "night_complete";
              nextGame.deadline = duration(15);
            } else {
              nextGame.phase = "day";
              nextGame.day = Number(game.day || 1) + 1;
              nextGame.turnIndex = 0;
              nextGame.votes = {};
              nextGame.nightActions = {};
              nextGame.deadline = duration(75);
            }
          }
        }
      } else {
        return json({ ok: true, ...(await gameView(row, user.id)) });
      }

      const updated = await saveRoom(row, { ...payload, status: nextGame.phase === "end" ? "FINISHED" : "PLAYING", game: nextGame }, "phase_advanced");
      await publish(updated);
      return json({ ok: true, ...(await gameView(updated, user.id)) });
    }

    if (event === "move") {
      const row = await readRoom(input.code);
      const game = row.payload?.game;
      if (!game) return fail("game_not_started", 409);
      const player = (game.players || []).find((v: any) => v.userId === user.id);
      if (!player) return fail("not_a_room_member", 403);
      if (player.alive === false) return fail("player_eliminated", 403);
      const x = Number(input.x), y = Number(input.y);
      if (!Number.isFinite(x) || !Number.isFinite(y) || x < 0 || x > 1672 || y < 0 || y > 941) {
        return fail("invalid_position");
      }
      const { data: current, error: positionError } = await admin.from("room_presence")
        .select("x,y,position_updated_at")
        .eq("user_id", user.id).eq("room_code", row.code).maybeSingle();
      if (positionError) throw positionError;
      if (!current || current.x === null || current.y === null) return fail("position_not_initialized", 409);
      const previousAt = current.position_updated_at ? Date.parse(current.position_updated_at) : Date.now() - 400;
      const elapsed = Math.max(0.08, Math.min(1.5, (Date.now() - previousAt) / 1000));
      const distance = Math.hypot(x - Number(current.x), y - Number(current.y));
      if (distance > 135 * elapsed + 20) return fail("move_too_fast", 429);
      const updatedAt = new Date().toISOString();
      const { error: updateError } = await admin.from("room_presence").update({
        x, y, position_updated_at: updatedAt,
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
            seat,
            isBot: true,
            status: "bot"
          });
          botIndex++;
        }
      }
      if (members.length < 6) return fail("not_enough_players", 409);
      const roles = roleSet(members.length);
      const players = members.map((m: any, index: number) => ({
        userId: m.id, name: m.name, seat: m.seat, characterKey: cleanCharacterKey(m.characterKey), role: roles[index], alive: true, isBot: !!m.isBot
      }));
      const deadline = Date.now() + 75000;
      const game = {
        status: "active", phase: "day", day: 1, deadline,
        players, votes: {}, nightActions: {}, events: []
      };
      const next = { ...payload, status: "PLAYING", game };
      const updated = await saveRoom(row, next, "game_started");
      await Promise.all(players.filter((player: any) => !player.isBot).map(async (player: any) => {
        const p = spawn(player.seat);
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
    return fail(message, message === "room_not_found" ? 404 : message === "not_a_room_member" || message === "host_only" ? 403 : message === "conflict" || message === "room_not_open" || message === "room_full" || message === "game_already_started" || message === "not_enough_players" ? 409 : known.has(message) ? 400 : 500);
  }
});