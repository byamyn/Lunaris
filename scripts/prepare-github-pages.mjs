import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

const root = process.cwd();
const output = join(root, "public");
const vercelOrigin = "https://lunaris-byamyn.vercel.app";
const supabaseUrl = process.env.SUPABASE_URL;
const publishableKey = process.env.SUPABASE_PUBLISHABLE_KEY;
if (!supabaseUrl || !publishableKey) {
  throw new Error("Missing SUPABASE_URL or SUPABASE_PUBLISHABLE_KEY GitHub Actions secret");
}

async function rewrite(path, replacements) {
  const file = join(output, path);
  let content = await readFile(file, "utf8");
  for (const [from, to] of replacements) {
    if (!content.includes(from)) {
      throw new Error(`Expected GitHub Pages path not found in ${path}: ${from}`);
    }
    content = content.replaceAll(from, to);
  }
  await writeFile(file, content);
}

// GitHub Pages serves this repository below /Lunaris/, so use document-relative assets.
await rewrite("index.html", [
  ['href="/styles.css?v=lobby-buttons-centered-glow-1"', 'href="styles.css?v=lobby-buttons-centered-glow-1"'],
  ['href="/premium.css?v=lobby-buttons-centered-glow-1"', 'href="premium.css?v=lobby-buttons-centered-glow-1"'],
  ['src="/js/engine.js"', 'src="js/engine.js"'],
  ['src="/js/core/config.js?v=refactor-core-1"', 'src="js/core/config.js?v=refactor-core-1"'],
  ['src="/js/core/audio.js?v=refactor-core-1"', 'src="js/core/audio.js?v=refactor-core-1"'],
  ['src="/js/core/background-effects.js?v=lobby-buttons-centered-glow-1"', 'src="js/core/background-effects.js?v=lobby-buttons-centered-glow-1"'],
  ['src="/js/rooms.js?v=default-avatar-1"', 'src="js/rooms.js?v=default-avatar-1"'],
  ['src="/js/pages/profile.js?v=refactor-pages-1"', 'src="js/pages/profile.js?v=refactor-pages-1"'],
  ['src="/js/pages/vault.js?v=refactor-pages-1"', 'src="js/pages/vault.js?v=refactor-pages-1"'],
  ['src="/js/pages/auth.js?v=refactor-auth-1"', 'src="js/pages/auth.js?v=refactor-auth-1"'],
  ['src="/js/pages/home.js?v=refactor-home-1"', 'src="js/pages/home.js?v=refactor-home-1"'],
  ['src="/js/pages/rooms-ui.js?v=refactor-rooms-ui-1"', 'src="js/pages/rooms-ui.js?v=refactor-rooms-ui-1"'],
  ['src="/js/pages/game-chat.js?v=refactor-game-chat-1"', 'src="js/pages/game-chat.js?v=refactor-game-chat-1"'],
  ['src="/js/pages/game.js?v=refactor-game-1"', 'src="js/pages/game.js?v=refactor-game-1"'],
  ['src="/js/core/bots.js?v=refactor-bots-1"', 'src="js/core/bots.js?v=refactor-bots-1"'],
  ['src="/js/controllers/local-game-loop.js?v=refactor-local-loop-1"', 'src="js/controllers/local-game-loop.js?v=refactor-local-loop-1"'],
  ['src="/js/controllers/auth.js?v=refactor-auth-controller-1"', 'src="js/controllers/auth.js?v=refactor-auth-controller-1"'],
  ['src="/js/controllers/room-session.js?v=refactor-room-session-1"', 'src="js/controllers/room-session.js?v=refactor-room-session-1"'],
  ['src="/js/controllers/vault.js?v=refactor-vault-controller-1"', 'src="js/controllers/vault.js?v=refactor-vault-controller-1"'],
  ['src="/js/controllers/form-events.js?v=refactor-form-events-1"', 'src="js/controllers/form-events.js?v=refactor-form-events-1"'],
  ['src="/js/controllers/click-events.js?v=refactor-click-events-2"', 'src="js/controllers/click-events.js?v=refactor-click-events-2"'],
  ['src="/js/core/stats.js?v=refactor-stats-1"', 'src="js/core/stats.js?v=refactor-stats-1"'],
  ['src="/js/pages/dialogs.js?v=refactor-dialogs-1"', 'src="js/pages/dialogs.js?v=refactor-dialogs-1"'],
  ['src="/js/pages/overlay.js?v=refactor-overlay-1"', 'src="js/pages/overlay.js?v=refactor-overlay-1"'],
  ['src="/js/app.js?v=refactor-click-context-live-1"', 'src="js/app.js?v=game-ui-cleanup-1"'],
]);
await rewrite("styles.css", [
  ['url("/assets/lunaris-background.jpg")', 'url("assets/lunaris-background.jpg")'],
]);
await rewrite("js/rooms.js", [
  ['fetch("/api/config"', 'fetch("config.json"'],
  ['redirectTo:window.location.origin', `redirectTo:"${vercelOrigin}"`],
]);

await writeFile(join(output, "config.json"), JSON.stringify({ url: supabaseUrl, publishableKey }));

console.log("Prepared GitHub Pages frontend in ./public");
