import type { IncomingMessage, ServerResponse } from "node:http";
import { createRoomServerClient, executeRoomCommand, RoomRevisionConflict } from "../apps/server/dist/serverless.js";

type ApiRequest = IncomingMessage & { body?: unknown };
type ApiResponse = ServerResponse & {
  status(code: number): ApiResponse;
  json(body: unknown): void;
};

const allowedEvents = new Set([
  "room:create", "room:join", "room:leave", "room:settings",
  "room:start", "game:action", "chat:send", "presence:heartbeat"
]);

const asObject = (value: unknown): Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {};

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Vary", "Origin");

  const origin = req.headers.origin;
  const host = req.headers.host;
  if (origin && host) {
    try {
      if (new URL(origin).host !== host) {
        res.status(403).json({ ok: false, error: "origin_forbidden" });
        return;
      }
    } catch {
      res.status(403).json({ ok: false, error: "origin_forbidden" });
      return;
    }
  }

  if (req.method === "OPTIONS") {
    res.setHeader("Allow", "POST, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Authorization, Content-Type");
    res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
    res.status(204).end();
    return;
  }
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST, OPTIONS");
    res.status(405).json({ ok: false, error: "method_not_allowed" });
    return;
  }

  const authorization = req.headers.authorization;
  const token = authorization?.startsWith("Bearer ") ? authorization.slice(7) : "";
  if (token.length < 20 || token.length > 8192) {
    res.status(401).json({ ok: false, error: "unauthorized" });
    return;
  }

  const body = asObject(req.body);
  const event = body.event;
  if (typeof event !== "string" || !allowedEvents.has(event)) {
    res.status(400).json({ ok: false, error: "bad_request" });
    return;
  }
  if (Buffer.byteLength(JSON.stringify(body.payload ?? {}), "utf8") > 16_384) {
    res.status(413).json({ ok: false, error: "payload_too_large" });
    return;
  }

  const supabaseUrl = process.env.SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceRoleKey) {
    res.status(503).json({ ok: false, error: "server_not_configured" });
    return;
  }

  try {
    const { createRoomServerClient, executeRoomCommand, RoomRevisionConflict } =
      await import("../apps/server/src/serverless.js");
    const supabase = createRoomServerClient(supabaseUrl, serviceRoleKey);
    const { data, error } = await supabase.auth.getUser(token);
    if (error || !data.user) {
      res.status(401).json({ ok: false, error: "unauthorized" });
      return;
    }

    const result = await executeRoomCommand(
      supabase,
      data.user.id,
      event as Parameters<typeof executeRoomCommand>[2],
      body.payload
    );
    res.status(result.ok ? 200 : result.error === "rate_limited" ? 429 : 400).json(result);
  } catch (error) {
    if (error instanceof RoomRevisionConflict || (error instanceof Error && error.message.includes("room_revision_conflict"))) {
      res.status(409).json({ ok: false, error: "room_conflict", retry: true });
      return;
    }
    console.error("Lunaris serverless room command failed", error);
    res.status(500).json({ ok: false, error: "server_error" });
  }
}
