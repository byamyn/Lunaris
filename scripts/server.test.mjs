import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, writeFile, readFile, copyFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { stripTypeScriptTypes } from "node:module";
import { pathToFileURL } from "node:url";

// Build a runnable copy of the Edge Function whose Supabase import points at the in-memory fake.
const src = "supabase/functions/lunaris-game/";
const dir = await mkdtemp(join(tmpdir(), "lunaris-fn-"));
for (const name of ["engine", "physics", "index"]) {
  let code = stripTypeScriptTypes(await readFile(src + name + ".ts", "utf8"));
  code = code.replace("npm:@supabase/supabase-js@2.91.0", pathToFileURL(join(process.cwd(), "scripts/fake-supabase.mjs")).href)
    .replace("./engine.ts", "./engine.mjs").replace("./physics.ts", "./physics.mjs").replace("./forest-map.js", "./forest-map.mjs");
  await writeFile(join(dir, name + ".mjs"), code);
}
await copyFile(src + "forest-map.js", join(dir, "forest-map.mjs"));

let handler;
globalThis.Deno = { env: { get: (k) => ({ SUPABASE_URL: "http://fake", SUPABASE_ANON_KEY: "anon", SUPABASE_SERVICE_ROLE_KEY: "service" })[k] }, serve: (h) => { handler = h; } };
await import(pathToFileURL(join(dir, "index.mjs")).href);
const { db } = await import(pathToFileURL(join(process.cwd(), "scripts/fake-supabase.mjs")).href);

const call = async (user, event, payload = {}) => {
  const res = await handler(new Request("http://fn", { method: "POST", headers: { Authorization: user ? "Bearer tok-" + user : "" }, body: JSON.stringify({ event, payload }) }));
  return { status: res.status, ...(await res.json()) };
};
const snapshot = () => db.room_snapshots[0];
const expire = () => { snapshot().payload.game.deadline = 0; };       // pretend the phase timer ran out
const users = ["u0", "u1", "u2", "u3", "u4", "u5"];

async function lobby(settings = {}) {
  db.reset();
  const made = await call("u0", "create", { code: "ABCD", playerCount: 6, name: "Host", ...settings });
  assert.equal(made.ok, true, JSON.stringify(made));
  for (const u of users.slice(1)) assert.equal((await call(u, "join", { code: "ABCD", name: u })).ok, true);
}

test("authentication is required", async () => {
  db.reset();
  assert.equal((await call(null, "list")).status, 401);
});

test("a full human match runs from lobby to a recorded result", async () => {
  await lobby({ publicVotes: true, revealRoles: true });
  const started = await call("u0", "start");
  assert.equal(started.ok, true, JSON.stringify(started));
  assert.equal(started.game.phase, "day");
  const roles = Object.fromEntries(snapshot().payload.game.players.map((p) => [p.userId, p.role]));
  const wolf = Object.keys(roles).find((u) => roles[u] === "wolf");
  assert.equal(Object.values(roles).filter((r) => r === "wolf").length, 1);

  // ---- movement: day only, validated by the server
  const spawn = db.room_presence.find((r) => r.user_id === "u0");
  const small = await call("u0", "move", { code: "ABCD", x: spawn.x + 3, y: spawn.y + 3 });
  assert.equal(small.ok, true, JSON.stringify(small));
  const teleport = await call("u0", "move", { code: "ABCD", x: spawn.x + 500, y: spawn.y });
  assert.equal(teleport.ok, false);
  assert.equal(teleport.error, "move_too_fast");
  assert.ok(Number.isFinite(teleport.x), "server returns its authoritative position");

  // ---- drive the match: ticks for timers, everyone votes for a villager each day
  let guard = 0, lastPhase = "";
  while (snapshot().payload.game.phase !== "end" && guard++ < 200) {
    const game = snapshot().payload.game;
    if (game.phase === "vote") {
      const alive = game.players.filter((p) => p.alive);
      const victim = alive.find((p) => p.role !== "wolf");
      for (const p of alive) {
        const target = p.userId === victim.userId ? alive.find((q) => q.userId !== p.userId && q.role !== "wolf" || q.userId === wolf && p.userId !== wolf)?.userId : victim.userId;
        const r = await call(p.userId, "vote", { code: "ABCD", targetUserId: target });
        assert.equal(r.ok, true, p.userId + " " + JSON.stringify(r));
      }
      const after = snapshot().payload.game;
      assert.notEqual(after.phase, "vote", "the vote must close early once everyone voted");
      continue;
    }
    if (game.phase === "hunter") { expire(); }
    expire();
    const tick = await call("u0", "tick", { code: "ABCD" });
    assert.equal(tick.ok, true, JSON.stringify(tick));
    if (game.phase !== "day" && lastPhase === "day") {
      const living = snapshot().payload.game.players.find((p) => p.alive).userId;
      const late = await call(living, "move", { code: "ABCD", x: 0, y: 0 });
      assert.equal(late.error, "movement_closed");
    }
    lastPhase = game.phase;
  }
  const final = snapshot().payload.game;
  assert.equal(final.phase, "end");
  assert.ok(["wolves", "villagers"].includes(final.winner));
  assert.equal(snapshot().room_status, "FINISHED");

  const recorded = db.rpcCalls.filter((c) => c.name === "record_lunaris_match");
  assert.equal(recorded.length, 1, "match is recorded exactly once");
  const args = recorded[0].args;
  assert.equal(args.p_room_code, snapshot().code);
  assert.equal(args.p_players.length, 6);
  assert.ok(["village", "wolves"].includes(args.p_winner));
  assert.ok(args.p_players.some((p) => p.role === "guard"), "guardian is stored as 'guard'");
  assert.equal(args.eligible, undefined);
});

test("a tie in the vote leads to a revote among the tied players only", async () => {
  await lobby();
  await call("u0", "start");
  const g = snapshot().payload.game;
  g.phase = "vote"; g.deadline = Date.now() + 60000; g.votes = {};
  const [a, b, c, d, e, f] = g.players.map((p) => p.userId);
  for (const [voter, target] of [[a, b], [b, a], [c, b], [d, a], [e, null], [f, null]]) {
    const r = await call(voter, "vote", { code: "ABCD", targetUserId: target });
    assert.equal(r.ok, true, JSON.stringify(r));
  }
  const game = snapshot().payload.game;
  assert.equal(game.phase, "vote");
  assert.equal(game.revote, true);
  const view = await call(a, "state", { code: "ABCD" });
  assert.deepEqual([...view.game.revoteCandidates].sort(), [a, b].sort());
  const bad = await call(c, "vote", { code: "ABCD", targetUserId: d });
  assert.equal(bad.error, "invalid_vote_target");
});

test("leaving a running match is handled and a finished game cannot be ticked", async () => {
  await lobby();
  await call("u0", "start");
  assert.equal((await call("u5", "leave")).ok, true);
  const dead = snapshot().payload.game.players.find((p) => p.userId === "u5");
  assert.equal(dead.alive, false);
  snapshot().payload.game.phase = "end";
  const tick = await call("u0", "tick", { code: "ABCD" });
  assert.equal(tick.game.phase, "end");
});

test("bot-filled rooms play to the end without being recorded in the statistics", async () => {
  db.reset();
  await call("u0", "create", { code: "WXYZ", playerCount: 8, fillBots: true, name: "Solo" });
  const started = await call("u0", "start");
  assert.equal(started.ok, true, JSON.stringify(started));
  assert.equal(started.game.players.length, 8);
  let guard = 0;
  while (snapshot().payload.game.phase !== "end" && guard++ < 300) {
    const game = snapshot().payload.game;
    if (game.phase === "vote") {
      const alive = game.players.filter((p) => p.alive && !p.isBot);
      for (const p of alive) await call(p.userId, "vote", { code: "WXYZ", targetUserId: null });
      if (snapshot().payload.game.phase !== "vote") continue;
    }
    expire();
    const tick = await call("u0", "tick", { code: "WXYZ" });
    assert.equal(tick.ok, true, JSON.stringify(tick));
  }
  assert.equal(snapshot().payload.game.phase, "end");
  assert.equal(db.rpcCalls.filter((c) => c.name === "record_lunaris_match").length, 0);
});
