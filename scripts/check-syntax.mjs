import { readdir } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { readFile } from "node:fs/promises";

async function collect(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) files.push(...await collect(path));
    else if (/\.(?:js|mjs|cjs)$/.test(entry.name)) files.push(path);
  }
  return files;
}

const files = [
  "admin.js",
  ...await collect("js"),
  ...await collect("scripts"),
].sort();

for (const file of files) {
  const result = spawnSync(process.execPath, ["--check", file], { stdio: "inherit" });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}

const legacyStartHandler = await readFile("js/controllers/click-events.js", "utf8");
if (legacyStartHandler.includes('ctx.createGame({players') || legacyStartHandler.includes('LunarisRooms.request("start")')) {
  throw new Error("Legacy match start must remain disabled; the forest map is the current play entry.");
}
const appShell = await readFile("js/app.js", "utf8");
for (const legacy of ["LunarisEngine", "LunarisBots", "LunarisLocalGameLoop", "LunarisGamePage", "createGame", "gameLoop", "applyAction", "viewFor"]) {
  if (appShell.includes(legacy)) throw new Error(`Retired match dependency remains in app.js: ${legacy}`);
}
const dialogs = await readFile("js/pages/dialogs.js", "utf8");
if (dialogs.includes("renderRoleReveal")) {
  throw new Error("Retired match role-reveal UI must not remain in the active dialogs module.");
}
const stats = await readFile("js/core/stats.js", "utf8");
if (stats.includes("function record(")) {
  throw new Error("Match result recording must not remain in the retired app statistics module.");
}
const html = await readFile("index.html", "utf8");
if (html.includes("game-disabled.js") || html.includes("audio.js")) {
  throw new Error("Retired match runtime scripts must not be loaded by the app shell.");
}
const roomUi = await readFile("js/pages/rooms-ui.js", "utf8");
if (!roomUi.includes("نظام المباراة القديم متوقف")) {
  throw new Error("Room UI must clearly indicate that legacy match start is unavailable.");
}

console.log(`Syntax checks passed for ${files.length} JavaScript files; legacy match-start guard passed.`);
