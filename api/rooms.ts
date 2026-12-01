import type { IncomingMessage, ServerResponse } from "node:http";
import { createClient } from "@supabase/supabase-js";

type ApiRequest = IncomingMessage;
type ApiResponse = ServerResponse & {
  status(code: number): ApiResponse;
  json(body: unknown): void;
};

type RoomMember = { id?: string; name?: string; left?: boolean };
type RoomSnapshot = {
  code?: string;
  status?: string;
  hostId?: string;
  members?: RoomMember[];
  settings?: { discussionSec?: number; voteSec?: number; publicVotes?: boolean };
};

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Vary", "Authorization");
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    res.status(405).json({ error: "method_not_allowed" });
    return;
  }

  const token = req.headers.authorization?.startsWith("Bearer ")
    ? req.headers.authorization.slice(7)
    : "";
  if (token.length < 20 || token.length > 8192) {
    res.status(401).json({ error: "unauthorized" });
    return;
  }

  const url = process.env.SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceRoleKey) {
    res.status(503).json({ error: "server_not_configured" });
    return;
  }

  try {
    const client = createClient(url, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false }
    });
    const { data: auth, error: authError } = await client.auth.getUser(token);
    if (authError || !auth.user || auth.user.is_anonymous) {
      res.status(401).json({ error: "unauthorized" });
      return;
    }

    const cutoff = new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString();
    const [snapshotResult, presenceResult] = await Promise.all([
      client.from("room_snapshots")
        .select("payload,updated_at")
        .gte("updated_at", cutoff)
        .order("updated_at", { ascending: false })
        .limit(100),
      client.from("room_presence")
        .select("user_id,room_code")
        .gt("expires_at", new Date().toISOString())
    ]);
    if (snapshotResult.error) throw snapshotResult.error;
    if (presenceResult.error) throw presenceResult.error;
    const onlineByRoom = new Map<string, Set<string>>();
    for (const presence of presenceResult.data ?? []) {
      const ids = onlineByRoom.get(presence.room_code) ?? new Set<string>();
      ids.add(presence.user_id);
      onlineByRoom.set(presence.room_code, ids);
    }

    const rooms = (snapshotResult.data ?? []).flatMap(row => {
      const room = row.payload as RoomSnapshot;
      if (!room || room.status !== "LOBBY" || typeof room.code !== "string" ||
          !/^[A-Z0-9]{4}-[A-Z0-9]{3}$/.test(room.code) || !Array.isArray(room.members)) return [];
      const onlineIds = onlineByRoom.get(room.code) ?? new Set<string>();
      const members = room.members.filter(member => !member.left && !!member.id && onlineIds.has(member.id));
      if (members.length === 0) return [];
      const host = members.find(member => member.id === room.hostId);
      return [{
        code: room.code,
        hostName: typeof host?.name === "string" ? host.name : "مضيف الغرفة",
        playerCount: members.length,
        maxPlayers: 18,
        minPlayers: 6,
        settings: {
          discussionSec: Number(room.settings?.discussionSec) || 120,
          voteSec: Number(room.settings?.voteSec) || 45,
          publicVotes: room.settings?.publicVotes === true
        }
      }];
    });

    res.status(200).json({ rooms });
  } catch (error) {
    console.error("Lunaris public room listing failed", error);
    res.status(500).json({ error: "server_error" });
  }
}
