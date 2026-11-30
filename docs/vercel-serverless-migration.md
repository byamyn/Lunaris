# Vercel serverless migration

## Goal

Run the complete Lunaris application on Vercel + the existing Lunaris Supabase project. Do not introduce Railway, Render, Redis, or another always-on host.

## Current blockers (verified in `main`)

- `apps/server/src/index.ts` creates one long-lived Node HTTP server and one Socket.IO server.
- `RoomManager` owns authoritative rooms, user-to-room indexes, phase timers, and reconnect grace timers in process memory.
- `room_snapshots` is written to Supabase, but it is a recovery snapshot, not a concurrency protocol. Two function instances can load the same snapshot and accept conflicting actions.
- The browser currently loads `/socket.io/socket.io.js` from the same long-running server and sends `guest:<id>` tokens. Production must not enable `LUNARIS_DEV_AUTH=1`.
- A Vercel Function can accept WebSockets, but it can reach its maximum duration and clients must reconnect. A WebSocket connection does not make process memory shared between function instances.

## Target architecture

1. **Vercel static delivery** serves `index.html`, `styles.css`, `app.js`, `assets/`, and the game UI under `/play`.
2. **Vercel Functions** provide the authenticated game gateway and WebSocket endpoint. The WebSocket client uses the WebSocket transport directly; no Socket.IO polling fallback.
3. **Supabase Auth** issues anonymous sessions for guest players (anonymous sign-in must be enabled) and normal sessions for registered players. The browser uses only the project URL and anon/publishable key.
4. **Postgres is authoritative.** Each room has a durable version. A narrowly scoped RPC validates the expected version, applies one command, advances the version, and writes the event in one transaction. A stale command is rejected and the client reloads the latest projection.
5. **Supabase Realtime Broadcast** distributes committed room events/projections to clients connected to different Vercel Function instances. Private room channels and authorization policies must prevent non-members from reading role data.
6. **Timers are durable deadlines, not process timers.** Store phase/deadline in Postgres. A Vercel Cron invocation advances expired phases using an idempotent RPC and broadcasts the committed result. Reconnects always derive remaining time from the persisted deadline.

## Migration sequence

### Stage 1 — static frontend and identity
- Vercel routes `/play` and its static assets to `apps/web`.
- The browser transport now uses Supabase Auth anonymous sessions and keeps the existing Socket.IO transport only as a local-development fallback.
- The Vercel project is configured for Node 22 and has the public Supabase URL and publishable key.

### Stage 2 — transactional room state
- Added versioned snapshots and an append-only event log.
- The Vercel command handler reloads authoritative snapshots for each request and commits mutations with compare-and-swap. Concurrent requests based on the same revision cannot both commit.
- Durable presence leases and database-backed command/chat rate limits replace per-function memory for these concerns.
- Each command builds per-player state projections only after the snapshot commit succeeds.

### Stage 3 — private realtime delivery
- Added `POST /api/room` for authenticated game commands and `GET /api/config` for public browser configuration.
- Supabase Realtime Broadcast uses private `user:<uuid>` topics. RLS allows each authenticated player to receive only their own topic; the browser never receives the service-role key.
- The browser sends a heartbeat every 15 seconds; each request also advances expired game deadlines from the persisted game state.

### Stage 4 — production verification
- Verify Supabase anonymous sign-in is enabled and Realtime public access is disabled.
- Configure the Vercel service-role secret, deploy a Preview, and test create/join/start/action/chat/reconnect with multiple players.
- Verify deadline recovery and concurrent-command conflicts against the deployed functions before production traffic is switched.

## Non-negotiable correctness and security checks

- Never use process memory as the source of truth for rooms, votes, role actions, or timers.
- Never put `SUPABASE_SERVICE_ROLE_KEY` in browser code or expose it in deployment output.
- Never enable `LUNARIS_DEV_AUTH` in production.
- Do not switch `/play` to the new gateway until the server and browser protocol are migrated together.
- Keep the current `main` deployment unchanged until all stages pass tests.

## Implementation status

### Implemented
- Added `room_snapshots.version`, `room_status`, and `phase_deadline`, plus a service-role-only compare-and-swap RPC and private event log.
- Added `room_presence` leases, database-backed general/chat rate limits, and a private Realtime RLS policy scoped to `user:<auth.uid()>`.
- Added stateless room restore, expired-presence cleanup, private player state synchronization, and deadline advancement from persisted deadlines.
- Added `api/room.ts`, which authenticates the Supabase JWT, executes a command against a fresh snapshot, commits via CAS, then publishes only recipient-specific events.
- Added `api/config.ts`, Vercel static rewrites, a generated `public/` output directory, and a 10-second function duration setting.
- Upgraded Vitest to `5.1.2`; dependency audit now reports zero vulnerabilities.
- Switched the hosted browser transport to Supabase Auth + private Realtime. Localhost retains the Socket.IO development fallback.
- Set the Vercel project runtime to Node 22 and configured the public `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` environment variables.

### Applied to the dedicated Lunaris Supabase project
- `20261130224651_versioned_room_snapshots`
- `20261130225442_private_realtime_presence`
- `20261130230204_rate_limit_buckets`
- Database checks confirm the private user-topic policy exists, service-role execution is granted, and authenticated clients have no direct access to the presence table or rate-limit RPC.
- Supabase security, performance, and health advisors currently return no warning findings.

### Remaining production blockers
- `SUPABASE_SERVICE_ROLE_KEY` is not yet configured in the Vercel project. Add it as an encrypted server-only environment variable for Preview and Production; never expose it to browser code or commit it.
- Supabase anonymous sign-in must be enabled in Authentication settings.
- Supabase Realtime's **Allow public access** setting must be disabled so the private-channel policy is enforced.
- A Vercel Preview deployment is serving the homepage, `/play`, the browser transport, and public config successfully (HTTP 200). The currently deployed revision's `/api/room` invocation still fails during module initialization; a guarded lazy-import fix is committed and CI passes, but it has not yet been deployed.
- Vercel's deployment API rejected the next Preview deployment with HTTP 402 because the team exceeded the free daily deployment API quota (retry after 24 hours). No production deployment was attempted.
- No successful multi-client game runtime test has been completed yet.
- CI now builds the server, prepares the Vercel static output, typechecks workspace and API routes, and runs tests. Latest run `46534366972` passed; `npm audit` reports zero vulnerabilities after upgrading Vitest to `5.1.2`.

Do not treat the Vercel migration as production-ready until these configuration steps and deployed multi-player tests pass.