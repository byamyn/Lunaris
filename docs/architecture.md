# Lunaris architecture

Lunaris is a mobile-first Arabic RTL Werewolf game.

## Active application

- `index.html`, `styles.css`, `premium.css`: the single web interface and its visual overrides.
- `js/engine.js`: game rules and player-safe projections for the browser.
- `supabase/functions/lunaris-game/engine.js`: identical server-side copy; Supabase Edge Functions must keep this local copy synchronized with the browser engine.
- `assets/`: static media copied into Vercel's public output by `scripts/prepare-vercel-public.mjs`.
- `js/app.js`: screens, rendering, local practice mode and interaction.
- `js/rooms.js`: Supabase Auth, private Realtime state subscription and room requests.
- `api/config.ts`: exposes only the public Supabase URL and publishable key.
- `supabase/functions/lunaris-game`: authoritative room and game commands, timers, bots and player-specific state.
- `supabase/migrations`: database schema and security policies.

## Security boundaries

- The browser never receives the full authoritative game state.
- Role-specific information is projected for each authenticated player.
- Room commands are validated by the Supabase Edge Function.
- Realtime subscriptions use private per-user channels.
- The Supabase service-role key must never be exposed to browser code or committed to this repository.

## Deployment

Vercel serves the static frontend and the small public configuration endpoint. Supabase provides authentication, the authoritative game function, persistence and Realtime broadcasts.

Anonymous sign-ins must be enabled in Supabase Auth for guest play.
