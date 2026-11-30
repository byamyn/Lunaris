# Lunaris

Lunaris is an Arabic RTL online social-deduction game inspired by Loup-Garou.

## Current repository state
The original HTML/CSS/SVG prototype is preserved. Multiplayer foundations are being added incrementally: a server-authoritative game engine, authenticated Socket.IO transport, and Supabase persistence.

## Requirements
- Node.js 22
- npm

## Workspace commands
```sh
npm install
npm run typecheck
npm test
npm run build
```

## Server environment
The server requires `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`; `PORT` and `WEB_ORIGIN` are optional. Never expose the service-role key to browser code.

## Play locally
`npm install && npm start`, then open http://localhost:3001/play (see [running and deploying](docs/running-and-deploying.md)).

## Documentation
- [Approved game rules](docs/game-rules.md)
- [Architecture and trust boundaries](docs/architecture.md)

## Implementation status
This foundation adds:
- A fixed role distribution for 6–18 players.
- Pure role assignment, vote resolution, win-condition, guard, and night-outcome rules.
- Initial unit tests for these rules.
- A full pure state machine (`game.ts`): night steps, dawn, discussion, vote/revote, hunter cascade, win check, disconnect expiry, and `viewFor()` per-player projections (no other player's role is ever included), with 23 additional tests.
- An authenticated Socket.IO server entrypoint.
- A dedicated Supabase schema migration with RLS enabled.

- Room manager (create/join by short code, host settings, auto-start 6–18, server timers firing `TIMEOUT`, 60 s reconnect grace, day/wolves/dead chat channels) with 11 tests.
- Socket.IO server wired to the room manager, static hosting of the site, and a dev guest-auth mode.
- Playable Arabic RTL mobile-first client in `apps/web` (role-card flip, night/dawn transitions, one-tap voting, chat, event log, role tutorial, mutable sounds).

Still to be implemented and verified: Supabase persistence of games, real sign-in UI, reconnect flow, private chat channels, frontend integration, and deployment configuration are still to be implemented and verified.
