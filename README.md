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

## Documentation
- [Approved game rules](docs/game-rules.md)
- [Architecture and trust boundaries](docs/architecture.md)

## Implementation status
This foundation adds:
- A fixed role distribution for 6–18 players.
- Pure role assignment, vote resolution, win-condition, guard, and night-outcome rules.
- Initial unit tests for these rules.
- An authenticated Socket.IO server entrypoint.
- A dedicated Supabase schema migration with RLS enabled.

The room lifecycle, full phase orchestration, reconnect flow, private chat channels, frontend integration, and deployment configuration are still to be implemented and verified.
