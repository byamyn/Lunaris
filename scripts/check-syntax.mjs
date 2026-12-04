import { spawnSync } from "node:child_process";

const files = [
  "supabase/functions/_shared/engine.js",
  "js/core/config.js",
  "js/core/stats.js",
  "js/core/audio.js",
  "js/core/background-effects.js",
  "js/core/character-viewer.js",
  "js/core/bots.js",
  "js/controllers/local-game-loop.js",
  "js/controllers/auth.js",
  "js/controllers/room-session.js",
  "js/controllers/vault.js",
  "js/controllers/form-events.js",
  "js/controllers/click-events.js",
  "js/pages/profile.js",
  "js/pages/vault.js",
  "js/pages/auth.js",
  "js/pages/home.js",
  "js/pages/dialogs.js",
  "js/pages/overlay.js",
  "js/pages/rooms-ui.js",
  "js/pages/game-chat.js",
  "js/pages/game.js",
  "js/rooms.js",
  "js/app.js",
];

for (const file of files) {
  const result = spawnSync(process.execPath, ["--check", file], { stdio: "inherit" });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}

console.log(`Syntax checks passed for ${files.length} JavaScript files.`);
