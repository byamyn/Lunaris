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

### Stage 1 — deployment-safe frontend and identity
- Add Vercel routing for static assets and the `/play` page.
- Replace implicit guest IDs with Supabase anonymous sign-in.
- Keep the existing Node server as a local development adapter only.

### Stage 2 — transactional room state
- Add room versioning, append-only events, and RPCs for create/join/leave/settings/start/action/chat.
- Enforce membership, host privileges, phase, deadline, and private role projections inside trusted server-side code / database functions.
- Add concurrent-action tests proving that only one command can commit against a given room version.

### Stage 3 — realtime gateway
- Add a Vercel WebSocket Function that authenticates the Supabase JWT, accepts commands, and subscribes to authorized Supabase Realtime Broadcast channels.
- Use direct WebSocket transport and exponential-backoff reconnects.
- Test multiple concurrent connections and multiple function instances.

### Stage 4 — durable timers and production hardening
- Add a Vercel Cron route and idempotent deadline-advance RPC.
- Add rate limits, payload validation, channel authorization, observability, and cleanup.
- Run the complete test suite and a multi-client deployment smoke test before switching production traffic.

## Non-negotiable correctness and security checks

- Never use process memory as the source of truth for rooms, votes, role actions, or timers.
- Never put `SUPABASE_SERVICE_ROLE_KEY` in browser code or expose it in deployment output.
- Never enable `LUNARIS_DEV_AUTH` in production.
- Do not switch `/play` to the new gateway until the server and browser protocol are migrated together.
- Keep the current `main` deployment unchanged until all stages pass tests.

## Implementation status

### Completed foundation
- Added `room_snapshots.version`, `room_status`, and `phase_deadline` as additive columns. Existing rows default to version 0 and remain readable.
- Added a private, service-role-only `room_snapshot_events` table.
- Added `public.commit_room_snapshot(...)`, an invoker-rights RPC that uses a version compare-and-swap. The snapshot update and its event-log insert commit in one transaction.
- Added server-side helpers to load snapshots with their CAS revisions and commit the next revision; stale writes are returned as conflicts, not success.
- Added a stateless restoration mode that marks only the requesting user connected, plus `advanceExpired()` to progress overdue phases from persisted deadlines without depending on a live timer.
- Added unit tests for successful commits, stale conflicts, invalid versions, database errors, stateless restoration, and deadline advancement.

### Verified against the Lunaris Supabase project
- Migration `20261130224651_versioned_room_snapshots` applied successfully.
- A database test committed revision 1, rejected a stale write at expected revision 0, committed revision 2, and verified both event rows.
- Test snapshot and event rows were deleted after verification.
- Privilege check confirmed `service_role` can execute the RPC and `authenticated` cannot.
- Supabase security checks returned no findings at warning severity.

### Not yet implemented
- The current Node Socket.IO server still uses its in-memory `RoomManager` and legacy snapshot upsert path.
- No Vercel API/WebSocket gateway has been switched on.
- Supabase anonymous sign-in has not been enabled or wired into the browser.
- Realtime channel authorization/fan-out and durable deadline processing are not yet connected.
- No Vercel deployment has been made or verified.

Do not route real players to a serverless gateway until the command handlers reload authoritative state, commit via this RPC, and build each player's private projection only after the commit succeeds.