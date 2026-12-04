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
if (!roomUi.includes('data-a="forest-start"') || !roomUi.includes("n<6")) {
  throw new Error("Room UI must route host start through the new forest game and require six real players.");
}
const roomSession = await readFile("js/controllers/room-session.js", "utf8");
if (!roomSession.includes('rooms.request("start")') || !roomSession.includes('d.setScreen("forest")')) {
  throw new Error("Room sessions must start the new forest game through the server.");
}
const rooms = await readFile("js/rooms.js", "utf8");
if (rooms.includes("signInAnonymously")) {
  throw new Error("Multiplayer must use registered accounts, not anonymous sign-in.");
}
const forest = await readFile("Lunaris-forest.html", "utf8");
if (!forest.includes("lunaris:forest-ready") || !forest.includes("applyOnlineState(state)")) {
  throw new Error("Forest engine must receive server-authoritative match state through its parent bridge.");
}
const bridge = await readFile("js/controllers/forest-bridge.js", "utf8");
if (!bridge.includes("event.source!==current.contentWindow") || !bridge.includes("event.origin!==location.origin")) {
  throw new Error("Forest parent bridge must validate iframe origin and source.");
}
const edge = await readFile("supabase/functions/lunaris-game/index.ts", "utf8");
if (edge.includes("game_system_removed") || !edge.includes('event === "start"') || !edge.includes("commit_room_snapshot")) {
  throw new Error("Supabase game endpoint must provide the server-backed room and start flow.");
}
if (!html.includes("forest-bridge.js")) {
  throw new Error("Forest bridge must be loaded by index.html.");
}

console.log(`Syntax checks passed for ${files.length} JavaScript files; legacy removal and multiplayer bridge guards passed.`);
