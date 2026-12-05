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
if (!roomUi.includes('data-a="forest-start"') || !roomUi.includes('canStart=cfg.fill||count>=MIN_PLAYERS') || !roomUi.includes('id="cf"')) {
  throw new Error("Room UI must route host start through the new forest game and allow bot-filled rooms.");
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
if (!forest.includes("nav = onlineMode ? null : Forest.buildNav(map)") || !forest.includes("sight = onlineMode ? function (x, y)")) {
  throw new Error("Online forest startup must skip expensive offline bot navigation and full-map sight precomputation.");
}
if (!forest.includes("lunaris:forest-ready") || !forest.includes("applyOnlineState(state)")) {
  throw new Error("Forest engine must receive server-authoritative match state through its parent bridge.");
}
if (!roomUi.includes("character.markup(member.characterKey") || !roomUi.includes("char--head")) {
  throw new Error("Waiting room must render each member's equipped character.");
}
if (roomUi.includes("جاهز</") || !roomUi.includes("متصل")) {
  throw new Error("Waiting room must not claim players are ready without a readiness system.");
}
if (!roomSession.includes("equippedCharacter()") || !roomSession.includes("characterKey:equippedCharacter()")) {
  throw new Error("Room creation and joining must transmit the equipped character identity.");
}
if (!forest.includes("myHero = me.characterKey") || !forest.includes("p.characterKey === 'lunaris-maid-character'")) {
  throw new Error("Forest actors must use each player's equipped character sprite.");
}
const bridge = await readFile("js/controllers/forest-bridge.js", "utf8");
if (!bridge.includes("event.source!==current.contentWindow") || !bridge.includes("event.origin!==location.origin")) {
  throw new Error("Forest parent bridge must validate iframe origin and source.");
}
const edge = await readFile("supabase/functions/lunaris-game/index.ts", "utf8");
if (!edge.includes("cleanCharacterKey") || !edge.includes("characterKey: cleanCharacterKey(v.characterKey)")) {
  throw new Error("Server room and match state must preserve validated character identities.");
}
if (edge.includes("game_system_removed") || !edge.includes('event === "start"') || !edge.includes("commit_room_snapshot")) {
  throw new Error("Supabase game endpoint must provide the server-backed room and start flow.");
}
if (!html.includes("forest-bridge.js")) {
  throw new Error("Forest bridge must be loaded by index.html.");
}
if (!bridge.includes('rooms.request("move"') || !bridge.includes("lunaris:move")) {
  throw new Error("Forest movement must pass through the authenticated server endpoint.");
}
if (!forest.includes("lunaris:position") || !forest.includes("applyOnlinePosition(position)")) {
  throw new Error("Forest must apply room-channel position updates to remote players.");
}
if (forest.includes('id="bNight"') || forest.includes('id="bCount"') || forest.includes('id="bHero"') || forest.includes('id="bDebug"') || forest.includes('id="bJson"') || forest.includes('id="json"')) {
  throw new Error("Developer-only match controls must not appear in the player interface.");
}
if (!forest.includes("onlineCountdown") || !forest.includes("Math.ceil(phEnd - t)") || !forest.includes("onlineMode || !(z.type === 'task' && !night)")) {
  throw new Error("Online match HUD must show the phase countdown and hide unsupported local task markers.");
}
if (!forest.includes("lunaris:action-result") || !forest.includes("escapePickText") || !forest.includes("pick-index")) {
  throw new Error("Player target selection must be readable, safely rendered, and show server action feedback.");
}
if (!forest.includes("pc-count") || !forest.includes("liveP().length") || !forest.includes("p.id === 0 ? ' me' : ''")) {
  throw new Error("Match roster must distinguish the current player and show the living-player count.");
}
const roomsClient = await readFile("js/rooms.js", "utf8");
if (!roomsClient.includes("subscribeRoom") || !roomsClient.includes('client.channel("room:"+nextCode')) {
  throw new Error("Room members must subscribe to their authorized private movement channel.");
}
if (!edge.includes('event === "move"') || !edge.includes("move_too_fast")) {
  throw new Error("The server must validate movement speed before broadcasting positions.");
}
const roomRealtimeMigration = await readFile("supabase/migrations/20261204132840_lunaris_room_realtime_broadcast_authorization.sql", "utf8");
if (!roomRealtimeMigration.includes("can_receive_lunaris_room_broadcast") || !roomRealtimeMigration.includes("for select")) {
  throw new Error("Private room movement broadcasts must be restricted to active members.");
}


const forestGame = await readFile("Lunaris-forest.html", "utf8");
if (!forestGame.includes('id="joystick"') || !forestGame.includes("joystickEl.setPointerCapture") || !forestGame.includes("limit=34")) {
  throw new Error("Mobile movement must use a bounded, dedicated virtual joystick.");
}
if (!forestGame.includes('id="round-result"') || !forestGame.includes('id="event-log"') || !forestGame.includes("renderEventLog(state.game.events || [])")) {
  throw new Error("Online matches must show readable round results and the event history.");
}
const sessionSource = await readFile("js/controllers/room-session.js", "utf8");
if (!sessionSource.includes("function queueReconnect()") || !sessionSource.includes("rooms.request(\"state\"")) {
  throw new Error("Room sessions must recover the authoritative match state after realtime reconnect.");
}
const gameFunction = await readFile("supabase/functions/lunaris-game/index.ts", "utf8");
if (!gameFunction.includes("events: Array.isArray(game.events)")) {
  throw new Error("The game state must expose the sanitized public event history.");
}
if (!((await readFile("styles.css", "utf8")).includes("--gold-hi:#ffe08a"))) {
  throw new Error("The application palette must retain the midnight-and-gold identity tokens.");
}

const forestBoot = await readFile("Lunaris-forest.html", "utf8");
if (!forestBoot.includes("function finishForestBoot()") || !forestBoot.includes("assetTimer = setTimeout") || !forestBoot.includes("تعذّر تحميل أحد ملفات الغابة")) {
  throw new Error("Forest startup must detect failed or stalled image assets instead of remaining on the loading screen.");
}
const forestPageSource = await readFile("js/pages/forest.js", "utf8");
if (!forestPageSource.includes("forest-boot-20261204-3")) {
  throw new Error("Forest iframe must use a fresh cache-busting version.");
}
const bridgeSource = await readFile("js/controllers/forest-bridge.js", "utf8");
if (!bridgeSource.includes('pending=null;') || !bridgeSource.includes('type:"lunaris:load-error"')) {
  throw new Error("Forest boot must discard stale pending state and report invalid server responses.");
}
if (!bridgeSource.includes("async function loadForestState()") || !bridgeSource.includes("frame()?.contentWindow!==targetWindow")) {
  throw new Error("Forest boot must retry state loading when the iframe is replaced during a pending request.");
}
if (!forestGame.includes("وصلت استجابة غير مكتملة للمباراة")) {
  throw new Error("Forest must show an actionable message instead of an endless loading screen.");
}

// Inline <script> blocks in standalone HTML pages are not covered by the file scan above;
// a stray character there silently disables the whole game scene.
const { mkdtemp, writeFile } = await import("node:fs/promises");
const { tmpdir } = await import("node:os");
const scratch = await mkdtemp(join(tmpdir(), "lunaris-inline-"));
for (const page of ["Lunaris-forest.html", "index.html", "admin.html"]) {
  const source = await readFile(page, "utf8");
  let index = 0;
  for (const match of source.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)) {
    const code = match[1];
    if (!code.trim() || /^\s*window\.[A-Z0-9_]+\s*=\s*"data:/.test(code)) continue;
    const file = join(scratch, page.replace(/\W/g, "_") + "_" + index++ + ".js");
    await writeFile(file, code);
    const result = spawnSync(process.execPath, ["--check", file], { encoding: "utf8" });
    if (result.status !== 0) throw new Error(`Inline script #${index} in ${page} has a syntax error:\n${result.stderr}`);
  }
}

console.log(`Syntax checks passed for ${files.length} JavaScript files and inline page scripts; legacy removal and multiplayer bridge guards passed.`);
