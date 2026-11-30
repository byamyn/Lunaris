# Architecture

Lunaris is being evolved from a static Arabic RTL prototype into a server-authoritative multiplayer game.

## Workspace
- `apps/web`: existing Arabic RTL UI (preserved during the backend foundation work).
- `apps/server`: Node.js + TypeScript + Socket.IO server.
- `packages/game-engine`: deterministic, side-effect-free game rules.
- `packages/shared`: shared event and DTO contracts (next milestone).
- `supabase/migrations`: versioned PostgreSQL schema.

## Trust boundaries
- The browser is an untrusted client and never decides game outcomes.
- Socket.IO authenticates Supabase access tokens with `auth.getUser`.
- The service-role key is server-only and must never be included in browser bundles.
- Private role information is sent only to the owning player; the wolf roster is sent only to living wolves.
- Persist game snapshots and append-only events in PostgreSQL. Reconnect tokens are stored as hashes, not plaintext.

## Phase ordering
LOBBY → NIGHT/GUARD → NIGHT/SEER → NIGHT/WOLVES → NIGHT/WITCH → DAWN → DISCUSSION → VOTE → REVOTE (when tied) → EXECUTION → WIN_CHECK.

Hunter deaths are resolved as an immediate cascade. Evaluate victory after each death, but defer closing the game until all mandatory hunter shots caused by that cascade have resolved.

## Persistence and concurrency
Every accepted action must be validated against the current phase, actor role, alive state, and deadline. Persist the state transition and event in one database transaction (implemented with narrowly scoped Postgres functions or a server transaction layer) before broadcasting the resulting public/private projections.
