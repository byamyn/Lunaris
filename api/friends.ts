import type { IncomingMessage, ServerResponse } from "node:http";
import { createClient } from "@supabase/supabase-js";

type Request = IncomingMessage & { body?: unknown };
type Response = ServerResponse & { status(code: number): Response; json(body: unknown): void };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const fail = (res: Response, status: number, error: string) => res.status(status).json({ error });

function readBody(value: unknown): Record<string, unknown> {
  if (typeof value === "string") {
    try { value = JSON.parse(value); } catch { return {}; }
  }
  return value && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown> : {};
}

export default async function handler(req: Request, res: Response): Promise<void> {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Vary", "Authorization");
  const token = req.headers.authorization?.startsWith("Bearer ")
    ? req.headers.authorization.slice(7) : "";
  if (token.length < 20 || token.length > 8192) return void fail(res, 401, "unauthorized");

  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return void fail(res, 503, "server_not_configured");

  try {
    const client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data: auth, error: authError } = await client.auth.getUser(token);
    if (authError || !auth.user || auth.user.is_anonymous) return void fail(res, 401, "unauthorized");
    const userId = auth.user.id;
    const { data: withinLimit, error: limitError } = await client.rpc("consume_room_command_limit", {
      p_user_id: userId, p_limit: 60, p_window_ms: 60000, p_bucket: "friends"
    });
    if (limitError) throw limitError;
    if (withinLimit !== true) return void fail(res, 429, "rate_limited");

    if (req.method === "GET") {
      const params = new URL(req.url || "/", "http://localhost").searchParams;
      const rawQuery = (params.get("q") || "").normalize("NFKC").replace(/[^\p{L}\p{N} _.-]/gu, "").trim().slice(0, 32);
      const { data: relations, error: relationError } = await client.from("friendships")
        .select("user_low,user_high,requested_by,status,created_at")
        .or(`user_low.eq.${userId},user_high.eq.${userId}`)
        .order("created_at", { ascending: false }).limit(100);
      if (relationError) throw relationError;

      const ids = new Set<string>();
      for (const relation of relations ?? []) {
        ids.add(relation.user_low === userId ? relation.user_high : relation.user_low);
      }
      let profiles: { id: string; display_name: string }[] = [];
      if (ids.size) {
        const { data, error } = await client.from("profiles").select("id,display_name").in("id", [...ids]);
        if (error) throw error;
        profiles = data ?? [];
      }
      const names = new Map(profiles.map(profile => [profile.id, profile.display_name]));
      const onlineIds = new Set<string>();
      if (ids.size) {
        const { data: presence, error: presenceError } = await client.from("player_presence")
          .select("user_id").in("user_id", [...ids]).gt("expires_at", new Date().toISOString());
        if (presenceError) throw presenceError;
        for (const row of presence ?? []) onlineIds.add(row.user_id);
      }
      const friends = (relations ?? []).filter(row => row.status === "accepted").map(row => {
        const id = row.user_low === userId ? row.user_high : row.user_low;
        return { id, name: names.get(id) || "لاعب", online: onlineIds.has(id) };
      });
      const incoming = (relations ?? []).filter(row => row.status === "pending" && row.requested_by !== userId).map(row => {
        const id = row.requested_by;
        return { id, name: names.get(id) || "لاعب" };
      });
      const outgoing = (relations ?? []).filter(row => row.status === "pending" && row.requested_by === userId).map(row => {
        const id = row.user_low === userId ? row.user_high : row.user_low;
        return { id, name: names.get(id) || "لاعب" };
      });

      let search: { id: string; name: string; relation: string }[] = [];
      if (rawQuery.length >= 2) {
        const { data, error } = await client.from("profiles").select("id,display_name")
          .ilike("display_name", `%${rawQuery}%`).neq("id", userId).limit(12);
        if (error) throw error;
        const relationById = new Map<string, string>();
        for (const row of relations ?? []) {
          const id = row.user_low === userId ? row.user_high : row.user_low;
          relationById.set(id, row.status === "accepted" ? "friend" : row.requested_by === userId ? "outgoing" : "incoming");
        }
        search = (data ?? []).map(profile => ({
          id: profile.id, name: profile.display_name, relation: relationById.get(profile.id) || "none"
        }));
      }
      return void res.status(200).json({ friends, incoming, outgoing, search });
    }

    if (req.method !== "POST") {
      res.setHeader("Allow", "GET, POST");
      return void fail(res, 405, "method_not_allowed");
    }
    const body = readBody(req.body);
    const action = body.action;
    const target = typeof body.userId === "string" ? body.userId.toLowerCase() : "";
    const requestId = typeof body.requestId === "string" ? body.requestId.toLowerCase() : "";
    if (action === "send" || action === "remove" || action === "cancel") {
      if (!UUID.test(target) || target === userId) return void fail(res, 400, "invalid_user");
      const low = userId < target ? userId : target;
      const high = userId < target ? target : userId;
      if (action === "send") {
        const { data: targetProfile, error: profileError } = await client.from("profiles")
          .select("id").eq("id", target).maybeSingle();
        if (profileError) throw profileError;
        if (!targetProfile) return void fail(res, 404, "user_not_found");
        const { data: existing, error } = await client.from("friendships")
          .select("requested_by,status").eq("user_low", low).eq("user_high", high).maybeSingle();
        if (error) throw error;
        if (existing?.status === "accepted") return void res.status(200).json({ ok: true, state: "friend" });
        if (existing?.status === "pending") {
          return void res.status(409).json({ error: existing.requested_by === userId ? "request_already_sent" : "request_received" });
        }
        const { error: insertError } = await client.from("friendships").insert({
          user_low: low, user_high: high, requested_by: userId, status: "pending"
        });
        if (insertError) throw insertError;
        return void res.status(200).json({ ok: true });
      }
      const query = client.from("friendships").delete().eq("user_low", low).eq("user_high", high);
      const { error } = action === "remove"
        ? await query.eq("status", "accepted")
        : await query.eq("status", "pending").eq("requested_by", userId);
      if (error) throw error;
      return void res.status(200).json({ ok: true });
    }

    if (action === "accept" || action === "decline") {
      if (!UUID.test(requestId)) return void fail(res, 400, "invalid_request");
      if (action === "accept") {
        const { data, error } = await client.from("friendships").update({ status: "accepted", updated_at: new Date().toISOString() })
          .eq("user_low", userId < requestId ? userId : requestId)
          .eq("user_high", userId < requestId ? requestId : userId)
          .eq("status", "pending").neq("requested_by", userId)
          .select("user_low").maybeSingle();
        if (error) throw error;
        if (!data) return void fail(res, 404, "request_not_found");
      } else {
        const { error } = await client.from("friendships").delete()
          .eq("user_low", userId < requestId ? userId : requestId)
          .eq("user_high", userId < requestId ? requestId : userId)
          .eq("status", "pending").neq("requested_by", userId);
        if (error) throw error;
      }
      return void res.status(200).json({ ok: true });
    }
    return void fail(res, 400, "invalid_action");
  } catch (error) {
    console.error("Lunaris friends API failed", error);
    return void fail(res, 500, "server_error");
  }
}
