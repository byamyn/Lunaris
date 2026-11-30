import { createServer } from "node:http";
import { Server } from "socket.io";
import { createClient } from "@supabase/supabase-js";

const port = Number(process.env.PORT ?? 3001);
const supabaseUrl = process.env.SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!supabaseUrl || !serviceRoleKey) {
  throw new Error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required.");
}

// Server-only client. Never expose this key to the browser.
const supabase = createClient(supabaseUrl, serviceRoleKey, {
  auth: { persistSession: false, autoRefreshToken: false }
});

const httpServer = createServer((request, response) => {
  if (request.url === "/health") {
    response.writeHead(200, { "content-type": "application/json" });
    response.end(JSON.stringify({ service: "lunaris-server", status: "ok" }));
    return;
  }
  response.writeHead(404);
  response.end();
});

const io = new Server(httpServer, {
  cors: { origin: process.env.WEB_ORIGIN?.split(",") ?? [], credentials: true }
});

io.use(async (socket, next) => {
  const token = socket.handshake.auth?.token;
  if (typeof token !== "string" || token.length < 20) return next(new Error("unauthorized"));
  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data.user) return next(new Error("unauthorized"));
  socket.data.userId = data.user.id;
  next();
});

io.on("connection", socket => {
  // Game events are added only after server-side authorization and state transitions exist.
  socket.emit("server:ready", { userId: socket.data.userId });
});

httpServer.listen(port, () => {
  console.log(`Lunaris server listening on :${port}`);
});
