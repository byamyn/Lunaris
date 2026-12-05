/* Server-side movement rules. The client predicts movement locally (smooth controls); the server is
   the authority and replays the same collision geometry (forest-map.js, generated from the client). */
import { Forest } from "./forest-map.js";

const map: any = Forest.buildMap();
export const WORLD = { width: Number(map.width), height: Number(map.height) };
export const CLIENT_SPEED = 110;                 // px/s, must equal SPEED in Lunaris-forest.html
/* Distance "credit" (token bucket): credit grows with real elapsed time at slightly more than the
   walking speed and every accepted step spends it. A burst after a network stall is tolerated up to
   CREDIT_CAP, but the sustained speed can never exceed CLIENT_SPEED * SPEED_ALLOWANCE, no matter how
   many packets a cheating client sends. */
export const CREDIT_CAP = 120;
export const SPEED_ALLOWANCE = 1.15;
const BODY = Number(map.radius) - 1.5;           // same clearance the client's move() enforces
const SWEEP_BODY = Number(map.radius) - 6;       // looser while sweeping: sliding around a corner is legal

export const spawnFor = (seat: number) => {
  const i = Math.max(0, Math.min(map.spawns.length - 1, Number(seat) - 1));
  return { x: map.spawns[i].x, y: map.spawns[i].y };
};
export const isWalkable = (x: number, y: number) => Forest.isFree(map, x, y, BODY);

export function validateMove(from: { x: number; y: number }, to: { x: number; y: number }, elapsedMs: number, credit: number = CREDIT_CAP) {
  const { x, y } = to;
  if (!Number.isFinite(x) || !Number.isFinite(y) || x < 0 || y < 0 || x > WORLD.width || y > WORLD.height) {
    return { ok: false, error: "invalid_position" };
  }
  const seconds = Math.max(0, Math.min(2, elapsedMs / 1000));
  const available = Math.min(CREDIT_CAP, (Number.isFinite(credit) ? credit : CREDIT_CAP) + CLIENT_SPEED * SPEED_ALLOWANCE * seconds);
  const distance = Math.hypot(x - from.x, y - from.y);
  if (distance > available + 0.5) return { ok: false, error: "move_too_fast" };
  if (!isWalkable(x, y)) return { ok: false, error: "blocked_position" };
  // Sweep the straight segment so a fast step cannot tunnel through a wall.
  const steps = Math.ceil(distance / 4);
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    if (!Forest.isFree(map, from.x + (x - from.x) * t, from.y + (y - from.y) * t, SWEEP_BODY)) {
      return { ok: false, error: "blocked_position" };
    }
  }
  return { ok: true, credit: Math.max(0, available - distance) };
}
