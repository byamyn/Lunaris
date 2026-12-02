import type { IncomingMessage, ServerResponse } from "node:http";

type ApiRequest = IncomingMessage;
type ApiResponse = ServerResponse & {
  status(code: number): ApiResponse;
  json(body: unknown): void;
};

export default function handler(req: ApiRequest, res: ApiResponse): void {
  const origin = req.headers.origin;
  const allowedOrigins = new Set([
    "https://byamyn.github.io",
    "https://lunaris-byamyn.vercel.app",
  ]);
  if (origin && allowedOrigins.has(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
  }
  res.setHeader("Cache-Control", "public, max-age=300, stale-while-revalidate=600");
  res.setHeader("X-Content-Type-Options", "nosniff");
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    res.status(405).json({ error: "method_not_allowed" });
    return;
  }
  const url = process.env.SUPABASE_URL;
  const publishableKey = process.env.SUPABASE_PUBLISHABLE_KEY;
  if (!url || !publishableKey) {
    res.status(503).json({ error: "public_supabase_config_missing" });
    return;
  }
  // These are intentionally public client settings, never the service-role key.
  res.status(200).json({ url, publishableKey });
}
