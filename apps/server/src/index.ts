import { createServer } from "node:http";
import { Server } from "socket.io";
import { createClient } from "@supabase/supabase-js";
import { RoomManager } from "./rooms.js";
import { deleteRoomSnapshot, loadRoomSnapshots, saveRoomSnapshots } from "./persistence.js";
import { serveStatic } from "./static.js";

const port = Number(process.env.PORT ?? 3001);
const devAuth = process.env.LUNARIS_DEV_AUTH === "1";
const supabaseUrl = process.env.SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

// Server-only client. Never expose this key to the browser.
const supabase = supabaseUrl && serviceRoleKey
  ? createClient(supabaseUrl, serviceRoleKey, { auth: { persistSession: false, autoRefreshToken: false } })
  : null;
if (!supabase && !devAuth) {
  throw new Error("Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY, or LUNARIS_DEV_AUTH=1 for local guest play.");
}
if (devAuth) console.warn("LUNARIS_DEV_AUTH=1: anonymous guest sessions are accepted. Do not use in production.");

const httpServer = createServer((request, response) => {
  if (request.url === "/health") {
    response.writeHead(200, { "content-type": "application/json" });
    response.end(JSON.stringify({ service: "lunaris-server", status: "ok" }));
    return;
  }
  void serveStatic(request, response).then(served => {
    if (!served) { response.writeHead(404); response.end(); }
  });
});

const io = new Server(httpServer, {
  cors: { origin: process.env.WEB_ORIGIN?.split(",") ?? [], credentials: true },
  maxHttpBufferSize: 10_000
});

const rooms = new RoomManager({
  now: () => Date.now(),
  random: Math.random,
  setTimer: (fn, ms) => { const t = setTimeout(fn, ms); return () => clearTimeout(t); },
  emit: (userId, event, payload) => { io.to(`user:${userId}`).emit(event, payload); },
  ...(supabase ? {
    persist: (snapshots) => saveRoomSnapshots(supabase, snapshots),
    deleteSnapshot: (code) => deleteRoomSnapshot(supabase, code)
  } : {})
});

if (supabase) {
  const restored = await loadRoomSnapshots(supabase);
  rooms.restore(restored);
  console.info(`Restored ${restored.length} Lunaris room snapshot(s) from Supabase.`);
}

io.use(async (socket, next) => {
  const token = socket.handshake.auth?.token;
  if (typeof token !== "string" || token.length < 12 || token.length > 4096) return next(new Error("unauthorized"));
  if (devAuth && token.startsWith("guest:")) {
    const id = token.slice(6);
    if (!/^[A-Za-z0-9-]{8,64}$/.test(id)) return next(new Error("unauthorized"));
    socket.data.userId = `guest-${id}`;
    return next();
  }
  if (!supabase) return next(new Error("unauthorized"));
  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data.user || data.user.is_anonymous) return next(new Error("unauthorized"));
  socket.data.userId = data.user.id;
  next();
});

type Ack = (response: unknown) => void;
const asObject = (v: unknown): Record<string, unknown> =>
  typeof v === "object" && v !== null ? (v as Record<string, unknown>) : {};

io.on("connection", socket => {
  const userId = socket.data.userId as string;
  void socket.join(`user:${userId}`);
  socket.emit("server:ready", { userId });
  rooms.connectionChanged(userId, true); // restores state + chat if this user is already seated

  const refreshPresence = (): void => {
    if (!supabase) return;
    void supabase.from("player_presence").upsert({
      user_id: userId,
      expires_at: new Date(Date.now() + 45_000).toISOString(),
      updated_at: new Date().toISOString()
    }, { onConflict: "user_id" }).then(({ error }) => {
      if (error) console.error("Lunaris player presence refresh failed", error);
    });
  };
  refreshPresence();
  const presenceTimer = supabase ? setInterval(refreshPresence, 15_000) : null;

  // Simple flood guard: at most 40 events per 10 seconds per socket.
  let windowStart = Date.now(), count = 0;
  const on = (event: string, handler: (payload: Record<string, unknown>) => unknown | Promise<unknown>): void => {
    socket.on(event, (payload: unknown, ack?: Ack) => {
      const now = Date.now();
      if (now - windowStart > 10_000) { windowStart = now; count = 0; }
      const reply: Ack = typeof ack === "function" ? ack : () => undefined;
      if (++count > 40) return reply({ ok: false, error: "rate_limited" });
      void (async () => {
        try {
          const result = await handler(asObject(payload));
          await rooms.flushPersistence();
          reply(result);
        } catch (error) {
          console.error(`handler ${event} failed`, error);
          reply({ ok: false, error: "server_error" });
        }
      })();
    });
  };

  on("room:create", p => rooms.create(userId, p.name));
  on("room:join", p => rooms.join(userId, p.name, p.code));
  on("room:leave", () => rooms.leave(userId));
  on("room:settings", p => rooms.setSettings(userId, p));
  on("room:start", () => rooms.start(userId));
  on("game:action", p => rooms.act(userId, p));
  on("chat:send", p => rooms.chat(userId, p.channel, p.text));
  on("room:invite", async p => {
    const targetId = typeof p.userId === "string" ? p.userId.toLowerCase() : "";
    const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    if (!uuid.test(targetId) || targetId === userId) return { ok: false, error: "invalid_target" };
    if (!supabase) return { ok: false, error: "not_friends" };
    const low = userId < targetId ? userId : targetId;
    const high = userId < targetId ? targetId : userId;
    const { data, error } = await supabase.from("friendships").select("status")
      .eq("user_low", low).eq("user_high", high).maybeSingle();
    if (error) throw error;
    if (data?.status !== "accepted") return { ok: false, error: "not_friends" };
    const activeSockets = await io.in(`user:${targetId}`).fetchSockets();
    if (activeSockets.length === 0) return { ok: false, error: "user_offline" };
    return rooms.invite(userId, targetId, true);
  });

  socket.on("disconnect", () => {
    if (presenceTimer) clearInterval(presenceTimer);
    void io.in(`user:${userId}`).fetchSockets().then(remaining => {
      if (remaining.length === 0) {
        rooms.connectionChanged(userId, false);
        if (supabase) {
          void supabase.from("player_presence").delete().eq("user_id", userId).then(({ error }) => {
            if (error) console.error("Lunaris player presence cleanup failed", error);
          });
        }
      }
    });
  });
});

httpServer.listen(port, () => {
  console.log(`Lunaris server listening on :${port} — open http://localhost:${port}/play`);
});
