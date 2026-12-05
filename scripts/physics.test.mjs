import test from "node:test";
import assert from "node:assert/strict";
import { Forest } from "../supabase/functions/lunaris-game/forest-map.js";
import { validateMove, spawnFor, isWalkable, CLIENT_SPEED } from "../supabase/functions/lunaris-game/physics.ts";

const map = Forest.buildMap();
const seeded = (seed = 7) => () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);

test("all 18 spawn points are walkable and identical to the client's", () => {
  for (let seat = 1; seat <= 18; seat++) {
    const s = spawnFor(seat);
    assert.equal(isWalkable(s.x, s.y), true, "seat " + seat);
    assert.deepEqual(s, { x: map.spawns[seat - 1].x, y: map.spawns[seat - 1].y });
  }
});

test("teleporting, flying through walls and leaving the map are rejected", () => {
  const s = spawnFor(1);
  assert.equal(validateMove(s, { x: s.x + 600, y: s.y }, 300).error, "move_too_fast");
  assert.equal(validateMove(s, { x: -5, y: 10 }, 300).error, "invalid_position");
  assert.equal(validateMove(s, { x: NaN, y: 10 }, 300).error, "invalid_position");
  // the central fire pit is solid
  assert.equal(validateMove({ x: 892, y: 380 }, { x: 892, y: 452 }, 900).ok, false);
  // waiting a long time does not bank distance
  assert.equal(validateMove(s, { x: s.x + 200, y: s.y }, 60000).error, "move_too_fast");
});

test("walking into the middle of a building is blocked", () => {
  const inside = { x: 850, y: 120 };               // inside the north building polygon
  assert.equal(isWalkable(inside.x, inside.y), false);
  assert.equal(validateMove({ x: 880, y: 300 }, inside, 800).ok, false);
});

test("honest players are never rejected: simulate the client's own movement with network jitter", () => {
  const rng = seeded(11);
  let rejected = 0, checks = 0;
  for (let run = 0; run < 40; run++) {
    const e = { ...spawnFor(1 + (run % 18)) };
    let angle = rng() * Math.PI * 2, sent = { ...e }, credit = 120, lastAt = 0, clock = 0;
    const dt = 1 / 60;
    for (let frame = 1; frame <= 60 * 25; frame++) {          // 25 seconds per run at 60 fps
      clock += dt * 1000;
      if (frame % 50 === 0) angle += (rng() - 0.5) * 3;        // change direction like a thumb on a joystick
      Forest.move(map, e, Math.cos(angle) * CLIENT_SPEED * dt, Math.sin(angle) * CLIENT_SPEED * dt);
      if (frame % 15 === 0) {                                  // client sends every 0.25 s
        checks++;
        const arrival = clock + (rng() - 0.5) * 160;           // ±80 ms of network jitter
        const verdict = validateMove(sent, e, Math.max(0, arrival - lastAt), credit);
        if (!verdict.ok) rejected++; else { sent = { x: e.x, y: e.y }; credit = verdict.credit; lastAt = arrival; }
      }
    }
  }
  assert.ok(checks >= 4000);
  assert.equal(rejected, 0, rejected + " of " + checks + " legitimate steps were rejected");
});

test("a speed hack is capped no matter how many packets are sent", () => {
  for (const hz of [4, 10, 30]) {
    let pos = { x: 892, y: 600 }, credit = 120, clock = 0, travelled = 0;
    const step = 220 / hz;                                      // cheater walks 220 px/s (2× the real speed)
    for (let i = 0; i < hz * 10; i++) {
      clock += 1000 / hz;
      const next = { x: pos.x + step, y: pos.y };
      const verdict = validateMove(pos, next, 1000 / hz, credit);
      if (verdict.ok) { travelled += step; pos = next; credit = verdict.credit; }
      else clock += 0;
    }
    assert.ok(travelled / 10 <= CLIENT_SPEED * 1.15 + 15, "hz " + hz + " averaged " + travelled / 10 + " px/s");
  }
});

test("a one-second network stall does not punish an honest player", () => {
  const from = { x: 892, y: 600 };
  assert.equal(validateMove(from, { x: from.x + 105, y: from.y }, 1000, 120).ok, true);
});

test("a thin fence cannot be tunnelled through with a quick step", () => {
  // the fence runs along y≈413 between x=169 and x=434
  const above = { x: 300, y: 398 }, below = { x: 300, y: 428 };
  assert.equal(isWalkable(above.x, above.y), true);
  assert.equal(isWalkable(below.x, below.y), true);
  assert.equal(validateMove(above, below, 400).error, "blocked_position");
});
