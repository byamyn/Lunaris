import type { IncomingMessage, ServerResponse } from "node:http";
import { createClient } from "@supabase/supabase-js";

type Request = IncomingMessage & { body?: unknown };
type Response = ServerResponse & { status(code: number): Response; json(body: unknown): void };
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
  if (req.method !== "GET" && req.method !== "PATCH") {
    res.setHeader("Allow", "GET, PATCH");
    return void fail(res, 405, "method_not_allowed");
  }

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

    const { data: allowed, error: limitError } = await client.rpc("consume_room_command_limit", {
      p_user_id: userId, p_limit: 30, p_window_ms: 60_000, p_bucket: "profile"
    });
    if (limitError) throw limitError;
    if (allowed !== true) return void fail(res, 429, "rate_limited");

    if (req.method === "PATCH") {
      const body = readBody(req.body);
      const raw = body.avatarUrl;
      if (raw !== null && (typeof raw !== "string" || raw.length > 500)) {
        return void fail(res, 400, "invalid_avatar_url");
      }
      let avatarUrl: string | null = null;
      if (typeof raw === "string" && raw.trim()) {
        try {
          const parsed = new URL(raw.trim());
          if (parsed.protocol !== "https:" || parsed.username || parsed.password) {
            return void fail(res, 400, "invalid_avatar_url");
          }
          avatarUrl = parsed.toString();
        } catch {
          return void fail(res, 400, "invalid_avatar_url");
        }
      }
      const { error } = await client.from("profiles")
        .update({ avatar_url: avatarUrl, updated_at: new Date().toISOString() })
        .eq("id", userId);
      if (error) throw error;
      return void res.status(200).json({ ok: true, avatarUrl });
    }

    const [{ data: profile, error: profileError }, { data: stats, error: statsError }, { data: playerRows, error: historyError }] = await Promise.all([
      client.from("profiles").select("display_name,avatar_url,created_at").eq("id", userId).maybeSingle(),
      client.from("player_stats").select("games_played,wins,losses").eq("user_id", userId).maybeSingle(),
      client.from("match_result_players")
        .select("match_id,role,team,won,match_results!inner(room_code,winner,ended_at,player_count)")
        .eq("user_id", userId)
        .order("ended_at", { foreignTable: "match_results", ascending: false }).limit(5)
    ]);
    if (profileError) throw profileError;
    if (statsError) throw statsError;
    if (historyError) throw historyError;

    const currentStats = stats ?? { games_played: 0, wins: 0, losses: 0 };
    const games = Number(currentStats.games_played) || 0;
    const wins = Number(currentStats.wins) || 0;
    const losses = Number(currentStats.losses) || 0;
    const history = (playerRows ?? []).map(row => {
      const match = Array.isArray(row.match_results) ? row.match_results[0] : row.match_results;
      return {
        id: row.match_id, roomCode: match?.room_code ?? "",
        winner: match?.winner ?? "", endedAt: match?.ended_at ?? null,
        playerCount: match?.player_count ?? 0, role: row.role, won: row.won
      };
    });
    return void res.status(200).json({
      profile: profile ?? { display_name: auth.user.user_metadata?.display_name ?? "لاعب جديد", avatar_url: null },
      stats: { gamesPlayed: games, wins, losses, winRate: games ? Math.round(wins / games * 100) : 0 },
      history
    });
  } catch (error) {
    console.error("Lunaris profile API failed", error);
    return void fail(res, 500, "server_error");
  }
}
