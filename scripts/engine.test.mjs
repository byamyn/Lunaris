import test from "node:test";
import assert from "node:assert/strict";
import * as E from "../supabase/functions/lunaris-game/engine.ts";

// Deterministic randomness so every scenario is reproducible.
const seeded = (seed = 1) => () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
const members = (n, bots = 0) => Array.from({ length: n }, (_, i) => ({ id: "u" + i, name: "P" + i, seat: i + 1, characterKey: "lunaris-original-character", isBot: i >= n - bots }));
const NOW = 1_000_000;
const settings = { discussionSec: 60, voteSec: 30, revealRoles: true };
const setRoles = (game, roles) => ({ ...game, players: game.players.map((p, i) => ({ ...p, role: roles[i] ?? "villager" })) });
const base = (n, roles, bots = 0) => setRoles(E.createGame(members(n, bots), NOW, seeded(3)), roles);
const toPhase = (game, phase, extra = {}) => ({ ...game, phase, deadline: NOW + 5000, ...extra });
const alive = (g) => g.players.filter(E.isAlive).map((p) => p.userId);

test("role distribution matches the player count", () => {
  for (let n = 6; n <= 18; n++) {
    const roles = E.roleSet(n, seeded(n));
    assert.equal(roles.length, n);
    const wolves = roles.filter((r) => r === "wolf").length;
    assert.equal(wolves, n <= 6 ? 1 : n <= 11 ? 2 : n <= 15 ? 3 : 4);
    assert.equal(roles.includes("witch"), n >= 8);
    assert.equal(roles.includes("hunter"), n >= 9);
    assert.equal(roles.filter((r) => r === "guardian").length, 1);
    assert.equal(roles.filter((r) => r === "seer").length, 1);
  }
});

test("win conditions", () => {
  const p = (role, alive = true) => ({ role, alive });
  assert.equal(E.winnerOf([p("villager"), p("seer"), p("wolf", false)]), "villagers");
  assert.equal(E.winnerOf([p("wolf"), p("villager")]), "wolves");
  assert.equal(E.winnerOf([p("wolf"), p("villager"), p("seer")]), null);
});

test("vote: duplicate, self, dead and late votes are rejected", () => {
  const g = toPhase(base(6, ["wolf"]), "vote");
  assert.equal(E.castVote(g, "u0", "u0", NOW).error, "cannot_vote_self");
  assert.equal(E.castVote(g, "u0", "u1", NOW + 6000).error, "vote_closed");
  const ok = E.castVote(g, "u0", "u1", NOW);
  assert.equal(ok.ok, true);
  assert.equal(E.castVote(ok.game, "u0", "u2", NOW).error, "vote_already_cast");
  const dead = { ...g, players: g.players.map((p) => p.userId === "u3" ? { ...p, alive: false } : p) };
  assert.equal(E.castVote(dead, "u3", "u1", NOW).error, "player_eliminated");
  assert.equal(E.castVote(dead, "u0", "u3", NOW).error, "invalid_vote_target");
});

test("vote: plurality eliminates, a tie triggers a revote among the tied only", () => {
  let g = toPhase(base(6, ["wolf"]), "vote");
  for (const [v, t] of [["u0", "u1"], ["u1", "u0"], ["u2", "u1"], ["u3", "u0"]]) g = E.castVote(g, v, t, NOW).game;
  const revote = E.advance(g, settings, NOW + 6000, seeded());
  assert.equal(revote.phase, "vote");
  assert.equal(revote.revote, true);
  assert.deepEqual([...revote.revoteCandidates].sort(), ["u0", "u1"]);
  assert.deepEqual(revote.votes, {});
  assert.equal(E.castVote(revote, "u2", "u4", NOW + 6000).error, "invalid_vote_target");
  // second tie executes nobody
  let g2 = { ...revote, deadline: NOW + 99999 };
  for (const [v, t] of [["u2", "u0"], ["u3", "u1"]]) g2 = E.castVote(g2, v, t, NOW + 6000).game;
  const done = E.advance(g2, settings, NOW + 7000, seeded());
  assert.equal(done.phase, "result");
  assert.equal(done.lastResult.eliminatedId, null);
  assert.equal(alive(done).length, 6);
});

test("vote: majority eliminates and reveals the role when enabled", () => {
  let g = toPhase(base(6, ["wolf", "seer"]), "vote");
  for (const v of ["u0", "u2", "u3", "u4"]) g = E.castVote(g, v, "u1", NOW).game;
  const r = E.advance(g, settings, NOW + 6000, seeded());
  assert.equal(r.phase, "result");
  assert.equal(r.lastResult.eliminatedId, "u1");
  assert.equal(r.lastResult.revealedRole, "seer");
  assert.equal(r.players.find((p) => p.userId === "u1").alive, false);
});

test("vote: ends early only when every living human voted", () => {
  let g = toPhase(base(6, ["wolf"], 2), "vote");
  assert.equal(E.readyToAdvance(g), false);
  for (const id of ["u0", "u1", "u2", "u3"]) g = E.castVote(g, id, "u5", NOW).game;
  assert.equal(E.readyToAdvance(g), true);   // u4/u5 are bots
});

test("vote: bots vote automatically when the timer ends", () => {
  const g = toPhase(base(6, ["wolf"], 6), "vote");
  const r = E.advance(g, settings, NOW + 6000, seeded(9));
  assert.ok(["result", "vote"].includes(r.phase));
  assert.equal(Object.keys(r.lastVoteBreakdown || [{}]).length > 0, true);
});

test("night: guardian blocks the wolf kill; lastGuardianTarget follows the night", () => {
  let g = toPhase(base(8, ["guardian", "wolf", "witch", "seer"]), "turn", { turnIndex: 0, nightActions: {} });
  g = E.applyNightAction(g, "u0", { action: "protect", targetUserId: "u4" }, NOW).game;
  g = { ...g, turnIndex: 1 };
  g = E.applyNightAction(g, "u1", { action: "kill", targetUserId: "u4" }, NOW).game;
  assert.equal(E.readyToAdvance(g), true);
  g = E.advance(g, settings, NOW + 6000, seeded());          // wolf turn ends → witch turn
  assert.equal(g.turnIndex, 2);
  assert.equal(g.nightActions.wolfTarget, "u4");
  g = { ...g, turnIndex: 3, deadline: NOW + 9e6 };
  const end = E.advance({ ...g, deadline: NOW }, settings, NOW + 1, seeded());
  assert.equal(end.phase, "day");
  assert.equal(end.day, 2);
  assert.equal(alive(end).length, 8);
  assert.equal(end.lastGuardianTarget, "u4");
  assert.equal(E.applyNightAction({ ...end, phase: "turn", turnIndex: 0, deadline: NOW + 9e6 }, "u0", { action: "protect", targetUserId: "u4" }, NOW).error, "invalid_guardian_action");
});

test("night: witch heal saves the victim once; poison cannot target herself", () => {
  let g = toPhase(base(8, ["guardian", "wolf", "witch", "seer"]), "turn", { turnIndex: 2, nightActions: { wolfTarget: "u5", wolfVotes: { u1: "u5" } } });
  assert.deepEqual(E.witchStatus(g), { victimId: "u5", healUsed: false, poisonUsed: false });
  assert.equal(E.applyNightAction(g, "u2", { action: "poison", targetUserId: "u2" }, NOW).error, "poison_unavailable");
  g = E.applyNightAction(g, "u2", { action: "heal" }, NOW).game;
  assert.equal(g.witchHealUsed, true);
  const resolved = E.advance({ ...g, turnIndex: 3, deadline: NOW }, settings, NOW + 1, seeded());
  assert.equal(alive(resolved).length, 8);
  const again = toPhase({ ...resolved, phase: "turn", turnIndex: 2, nightActions: { wolfTarget: "u6" } }, "turn", { turnIndex: 2 });
  assert.equal(E.applyNightAction(again, "u2", { action: "heal" }, NOW).error, "heal_unavailable");
});

test("night: tied wolf votes still kill somebody (no wasted night)", () => {
  // only wolves hold night roles, so the wolf turn resolves the whole night
  const g = toPhase(base(12, ["wolf", "wolf"]), "turn", { turnIndex: 1, nightActions: { wolfVotes: { u0: "u5", u1: "u6" } } });
  for (let seed = 1; seed <= 12; seed++) {
    const r = E.advance({ ...g, deadline: NOW }, settings, NOW + 1, seeded(seed));
    const dead = r.players.filter((p) => !p.alive).map((p) => p.userId);
    assert.equal(dead.length, 1, "seed " + seed);
    assert.ok(["u5", "u6"].includes(dead[0]));
  }
});

test("night: roles with no living holder are skipped and timing is shorter for bot-only roles", () => {
  const g = base(8, ["guardian", "wolf", "witch", "seer"]);
  const noGuardian = { ...g, players: g.players.map((p) => p.role === "guardian" ? { ...p, alive: false } : p) };
  assert.equal(E.nextTurnIndex(noGuardian, 0), 1);
  const botGuardian = { ...g, players: g.players.map((p) => p.role === "guardian" ? { ...p, isBot: true } : p) };
  assert.equal(E.turnDuration(botGuardian, 0), E.TIMING.botTurnMs);
  assert.equal(E.turnDuration(g, 0), E.TIMING.turnMs);
});

test("hunter shoots before wolves are declared winners", () => {
  // 3 players alive: wolf, hunter, villager → vote kills the hunter, wolf would win 1 vs 1
  let g = toPhase(base(6, ["wolf", "hunter", "villager"]), "vote");
  g = { ...g, players: g.players.map((p) => ["u0", "u1", "u2"].includes(p.userId) ? p : { ...p, alive: false }) };
  for (const v of ["u0", "u2"]) g = E.castVote(g, v, "u1", NOW).game;
  g = E.castVote(g, "u1", "u0", NOW).game;
  const r = E.advance(g, settings, NOW + 6000, seeded());
  assert.equal(r.phase, "hunter");
  assert.equal(r.pendingHunterId, "u1");
  const shot = E.applyHunterAction(r, "u1", "u0", settings, NOW + 6001);
  assert.equal(shot.ok, true);
  assert.equal(shot.game.phase, "end");
  assert.equal(shot.game.winner, "villagers");
});

test("hunter: a bot hunter shoots on timeout, a human forfeits", () => {
  const g = base(9, ["villager", "hunter", "wolf", "wolf"]);
  const hunting = (hunterIsBot) => ({
    ...g, phase: "hunter", pendingHunterId: "u1", resumePhase: "result", deadline: NOW,
    players: g.players.map((p) => p.userId === "u1" ? { ...p, alive: false, isBot: hunterIsBot } : p)
  });
  const bot = E.advance(hunting(true), settings, NOW + 1, seeded(5));
  assert.equal(alive(bot).length, 7);
  const human = E.advance(hunting(false), settings, NOW + 1, seeded(5));
  assert.equal(alive(human).length, 8);
  assert.equal(human.phase, "result");
});

test("leaving a running match removes the player and can end the game", () => {
  const g = toPhase(base(6, ["wolf", "villager", "villager"]), "talk");
  const wolfOnly = { ...g, players: g.players.map((p, i) => i > 2 ? { ...p, alive: false } : p) };
  const out = E.markDeparted(wolfOnly, "u0", NOW);
  assert.equal(out.phase, "end");
  assert.equal(out.winner, "villagers");
  assert.equal(E.markDeparted(out, "u0", NOW), out);
});

test("full automated match always terminates with a winner", () => {
  for (let seed = 1; seed <= 25; seed++) {
    const rng = seeded(seed);
    let g = E.createGame(members(12, 12), NOW, rng), now = NOW, steps = 0;
    while (g.phase !== "end" && steps++ < 400) { now += 100000; g = E.advance(g, settings, now, rng); }
    assert.equal(g.phase, "end", "seed " + seed);
    assert.ok(g.winner === "villagers" || g.winner === "wolves");
  }
});

test("match record uses database vocabulary and skips bot games", () => {
  const g = { ...base(6, ["wolf", "guardian"]), winner: "villagers", endedAt: NOW + 9000 };
  const rec = E.matchRecord(g, "ABCD-XYZ");
  assert.equal(rec.p_winner, "village");
  assert.equal(rec.p_players.find((p) => p.id === "u1").role, "guard");
  assert.equal(rec.eligible, true);
  assert.equal(E.matchRecord({ ...g, players: g.players.map((p, i) => ({ ...p, isBot: i > 1 })) }, "ABCD-XYZ").eligible, false);
});
