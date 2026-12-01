import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { RoomManager, type PersistedRoom } from "./rooms.js";
import { commitRoomSnapshot, loadVersionedRoomSnapshots } from "./persistence.js";

export function createRoomServerClient(url: string, serviceRoleKey: string): SupabaseClient {
  return createClient(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false }
  });
}

export class RoomRevisionConflict extends Error {
  constructor() {
    super("room_revision_conflict");
    this.name = "RoomRevisionConflict";
  }
}

type PlayerEvent =
  | "room:create"
  | "room:join"
  | "room:leave"
  | "room:settings"
  | "room:start"
  | "game:action"
  | "chat:send"
  | "room:invite"
  | "presence:heartbeat";

type OutgoingEvent = { event: string; payload: unknown };

const objectValue = (value: unknown): Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {};

async function publishPrivateEvents(
  client: SupabaseClient,
  events: Map<string, OutgoingEvent[]>
): Promise<void> {
  await Promise.all([...events].map(async ([userId, messages]) => {
    const channel = client.channel(`user:${userId}`, { config: { private: true } });
    try {
      for (const message of messages) {
        const status = await channel.send({
          type: "broadcast",
          event: message.event,
          payload: message.payload
        });
        if (status !== "ok") {
          // The database commit is authoritative; a reconnect/heartbeat can resync the view.
          console.error("Lunaris Realtime delivery failed", { userId, event: message.event, status });
        }
      }
    } finally {
      await client.removeChannel(channel);
    }
  }));
}

/**
 * Execute one authenticated game command against a freshly loaded snapshot.
 * A command is acknowledged only after its snapshot revision commits atomically.
 */
export async function executeRoomCommand(
  client: SupabaseClient,
  userId: string,
  event: PlayerEvent,
  rawPayload: unknown
): Promise<{ ok: boolean; error?: string; [key: string]: unknown }> {
  const payload = objectValue(rawPayload);

  const { data: allowed, error: limitError } = await client.rpc("consume_room_command_limit", {
    p_user_id: userId,
    p_limit: 40,
    p_window_ms: 10_000,
    p_bucket: "general"
  });
  if (limitError) throw new Error(`Rate-limit check failed: ${limitError.message}`);
  if (allowed !== true) return { ok: false, error: "rate_limited" };
  if (event === "chat:send") {
    const { data: chatAllowed, error: chatLimitError } = await client.rpc("consume_room_command_limit", {
      p_user_id: userId,
      p_limit: 1,
      p_window_ms: 400,
      p_bucket: "chat"
    });
    if (chatLimitError) throw new Error(`Chat rate-limit check failed: ${chatLimitError.message}`);
    if (chatAllowed !== true) return { ok: false, error: "rate_limited" };
  }

  const now = Date.now();
  const { error: expiredPresenceError } = await client.from("room_presence")
    .delete()
    .lt("expires_at", new Date(now).toISOString());
  if (expiredPresenceError) throw new Error(`Could not clean expired Lunaris room presence: ${expiredPresenceError.message}`);
  const { error: expiredPlayersError } = await client.from("player_presence")
    .delete()
    .lt("expires_at", new Date(now).toISOString());
  if (expiredPlayersError) throw new Error(`Could not clean expired player presence: ${expiredPlayersError.message}`);

  const [loaded, presenceResult] = await Promise.all([
    loadVersionedRoomSnapshots(client),
    client.from("player_presence")
      .select("user_id")
      .gt("expires_at", new Date(now).toISOString())
  ]);
  if (presenceResult.error) throw new Error(`Could not load player presence: ${presenceResult.error.message}`);

  const versions = new Map<string, number>();
  const savedPayloads = new Map<string, string>();
  for (const item of loaded) {
    versions.set(item.room.code, item.version);
    savedPayloads.set(item.room.code, JSON.stringify(item.room));
  }

  const onlineIds = new Set<string>(
    (presenceResult.data ?? []).map((row: { user_id: string }) => row.user_id)
  );
  // The current authenticated request itself proves this player is online.
  onlineIds.add(userId);

  const outgoing = new Map<string, OutgoingEvent[]>();
  const emit = (recipient: string, name: string, message: unknown): void => {
    const list = outgoing.get(recipient) ?? [];
    list.push({ event: name, payload: message });
    outgoing.set(recipient, list);
  };

  const manager = new RoomManager({
    now: () => Date.now(),
    random: Math.random,
    graceMs: 0,
    setTimer: () => () => undefined,
    emit,
    persist: async (rooms: PersistedRoom[]) => {
      for (const room of rooms) {
        const fingerprint = JSON.stringify(room);
        if (savedPayloads.get(room.code) === fingerprint) continue;
        const expectedVersion = versions.get(room.code) ?? 0;
        const committed = await commitRoomSnapshot(client, room, expectedVersion);
        if (!committed) throw new RoomRevisionConflict();
        versions.set(room.code, committed.version);
        savedPayloads.set(room.code, fingerprint);
      }
    },
    deleteSnapshot: async (code: string) => {
      const expectedVersion = versions.get(code);
      if (expectedVersion === undefined) return;
      const { data, error } = await client.from("room_snapshots")
        .delete()
        .eq("code", code)
        .eq("version", expectedVersion)
        .select("code");
      if (error) throw new Error(`Could not delete Lunaris room snapshot: ${error.message}`);
      if (!data?.length) throw new RoomRevisionConflict();
      versions.delete(code);
      savedPayloads.delete(code);
    }
  });

  const previousRooms = new Map(loaded.map(item => [item.room.code, item.room] as const));
  manager.restore(loaded.map(item => item.room), [...onlineIds]);
  manager.expireDisconnected();
  manager.syncUser(userId);
  manager.advanceExpired();

  let result: { ok: boolean; error?: string; [key: string]: unknown };
  switch (event) {
    case "room:create":
      result = manager.create(userId, payload.name);
      break;
    case "room:join":
      result = manager.join(userId, payload.name, payload.code);
      break;
    case "room:leave":
      result = manager.leave(userId);
      break;
    case "room:settings":
      result = manager.setSettings(userId, payload);
      break;
    case "room:start":
      result = manager.start(userId);
      break;
    case "game:action":
      result = manager.act(userId, payload);
      break;
    case "chat:send":
      result = manager.chat(userId, payload.channel, payload.text);
      break;
    case "room:invite": {
      const targetId = typeof payload.userId === "string" ? payload.userId.toLowerCase() : "";
      const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
      if (!uuid.test(targetId) || targetId === userId) {
        result = { ok: false, error: "invalid_target" };
        break;
      }
      const low = userId < targetId ? userId : targetId;
      const high = userId < targetId ? targetId : userId;
      const { data: friendship, error: friendshipError } = await client.from("friendships")
        .select("status").eq("user_low", low).eq("user_high", high).maybeSingle();
      if (friendshipError) throw new Error(`Could not verify friendship: ${friendshipError.message}`);
      if (friendship?.status !== "accepted") {
        result = { ok: false, error: "not_friends" };
        break;
      }
      if (!onlineIds.has(targetId)) {
        result = { ok: false, error: "user_offline" };
        break;
      }
      result = manager.invite(userId, targetId, true);
      break;
    }
    case "presence:heartbeat":
      result = { ok: true };
      break;
    default:
      result = { ok: false, error: "bad_request" };
  }

  const completedAt = new Date().toISOString();
  for (const room of manager.snapshot()) {
    const game = room.game;
    const wasFinished = previousRooms.get(room.code)?.game?.phase === "GAME_OVER";
    if (!game || game.phase !== "GAME_OVER" || wasFinished || !game.winner || room.startedAt === null) continue;
    const { error: recordError } = await client.rpc("record_lunaris_match", {
      p_room_code: room.code,
      p_started_at: new Date(room.startedAt).toISOString(),
      p_ended_at: completedAt,
      p_winner: game.winner,
      p_players: game.players.map(player => ({
        id: player.id, name: player.name, role: player.role, alive: player.alive
      }))
    });
    if (recordError) throw new Error("Could not record Lunaris match: " + recordError.message);
  }

  await manager.flushPersistence();

  const currentRoom = manager.snapshot().find(room =>
    room.members.some(member => member.id === userId && !member.left)
  );
  if (currentRoom) {
    const { error } = await client.from("room_presence").upsert({
      user_id: userId,
      room_code: currentRoom.code,
      expires_at: new Date(Date.now() + 60_000).toISOString(),
      updated_at: new Date().toISOString()
    }, { onConflict: "user_id" });
    if (error) throw new Error(`Could not refresh Lunaris presence: ${error.message}`);
  } else {
    const { error } = await client.from("room_presence").delete().eq("user_id", userId);
    if (error) throw new Error(`Could not clear Lunaris presence: ${error.message}`);
  }

  const { error: playerPresenceError } = await client.from("player_presence").upsert({
    user_id: userId,
    expires_at: new Date(Date.now() + 45_000).toISOString(),
    updated_at: new Date().toISOString()
  }, { onConflict: "user_id" });
  if (playerPresenceError) throw new Error(`Could not refresh player presence: ${playerPresenceError.message}`);

  await publishPrivateEvents(client, outgoing);
  return result;
}
