import type { IncomingMessage, ServerResponse } from "node:http";
import { createClient } from "@supabase/supabase-js";

type Request = IncomingMessage;
type Response = ServerResponse & { status(code: number): Response; json(body: unknown): void };
const fail = (res: Response, status: number, error: string) => res.status(status).json({ error });

export default async function handler(req: Request, res: Response): Promise<void> {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Vary", "Authorization");
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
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
      p_user_id: userId, p_limit: 60, p_window_ms: 60_000, p_bucket: "match_stats"
    });
    if (limitError) throw limitError;
    if (allowed !== true) return void fail(res, 429, "rate_limited");

    const view = new URL(req.url || "/", "http://localhost").searchParams.get("view");
    if (view === "history") {
      const { data: playerRows, error: playerError } = await client.from("match_result_players")
        .select("match_id,role,team,won,alive_at_end,match_results!inner(ended_at)")
        .eq("user_id", userId)
        .order("ended_at", { foreignTable: "match_results", ascending: false }).limit(50);
      if (playerError) throw playerError;
      const rows = playerRows ?? [];
      if (!rows.length) return void res.status(200).json({ history: [] });

      const ids = [...new Set(rows.map(row => row.match_id))];
      const { data: matches, error: matchError } = await client.from("match_results")
        .select("id,room_code,winner,player_count,started_at,ended_at,duration_seconds")
        .in("id", ids).order("ended_at", { ascending: false });
      if (matchError) throw matchError;
      const byId = new Map(rows.map(row => [row.match_id, row] as const));
      return void res.status(200).json({
        history: (matches ?? []).map(match => {
          const player = byId.get(match.id);
          return {
            id: match.id, roomCode: match.room_code, winner: match.winner,
            playerCount: match.player_count, startedAt: match.started_at,
            endedAt: match.ended_at, durationSeconds: match.duration_seconds,
            role: player?.role, team: player?.team, won: player?.won,
            aliveAtEnd: player?.alive_at_end
          };
        })
      });
    }

    if (view === "leaderboard") {
      const { data: stats, error: statsError } = await client.from("player_stats")
        .select("user_id,games_played,wins,losses")
        .gt("games_played", 0)
        .order("wins", { ascending: false })
        .order("games_played", { ascending: false })
        .limit(100);
      if (statsError) throw statsError;
      const rows = stats ?? [];
      if (!rows.length) return void res.status(200).json({ leaderboard: [] });
      const ids = rows.map(row => row.user_id);
      const { data: profiles, error: profilesError } = await client.from("profiles")
        .select("id,display_name").in("id", ids);
      if (profilesError) throw profilesError;
      const names = new Map((profiles ?? []).map(profile => [profile.id, profile.display_name] as const));
      return void res.status(200).json({
        leaderboard: rows.map((row, index) => ({
          rank: index + 1, id: row.user_id,
          name: names.get(row.user_id) || "لاعب",
          gamesPlayed: row.games_played, wins: row.wins, losses: row.losses,
          winRate: row.games_played ? Math.round(row.wins / row.games_played * 100) : 0
        }))
      });
    }

    return void fail(res, 400, "invalid_view");
  } catch (error) {
    console.error("Lunaris match history API failed", error);
    return void fail(res, 500, "server_error");
  }
}
