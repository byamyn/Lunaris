import {
  assignRoles, canGuardTarget, getWinner, resolveNightOutcome, resolveVote,
  type Role, type Team, type Winner
} from "./rules.js";

/* ───────────── Types ───────────── */

export type Phase =
  | "NIGHT_GUARD" | "NIGHT_SEER" | "NIGHT_WOLVES" | "NIGHT_WITCH"
  | "DAWN" | "DISCUSSION" | "VOTE" | "REVOTE" | "HUNTER_SHOT" | "GAME_OVER";

export interface Settings {
  nightStepMs: number;
  dawnMs: number;
  discussionMs: number;
  voteMs: number;
  hunterMs: number;
  publicVotes: boolean;
}

export const DEFAULT_SETTINGS: Readonly<Settings> = {
  nightStepMs: 20_000, dawnMs: 6_000, discussionMs: 120_000,
  voteMs: 45_000, hunterMs: 20_000, publicVotes: false
};

export interface Player { id: string; name: string; role: Role; alive: boolean }

export type LogEvent =
  | { kind: "dawn"; night: number; peaceful: boolean }
  | { kind: "death"; id: string; role: Role; reason: "night" | "execution" | "hunter" | "left" }
  | { kind: "revote"; candidates: string[] }
  | { kind: "no_execution" }
  | { kind: "hunter_skipped"; id: string }
  | { kind: "game_over"; winner: Team };

export interface GameState {
  settings: Settings;
  phase: Phase;
  night: number;
  deadline: number | null;
  players: Player[];
  /** Players who already acted in the current phase (one-shot actions and vote completion). */
  done: string[];
  guard: { target: string | null; last: string | null };
  seerChecks: { night: number; target: string; team: Team }[];
  wolfVotes: Record<string, string>;
  wolfTarget: string | null;
  witch: { saveUsed: boolean; poisonUsed: boolean; save: boolean; poison: string | null };
  votes: Record<string, string>;
  tied: string[];
  hunterQueue: string[];
  resume: "DAWN" | "NIGHT" | null;
  /** Temporarily suspended phase while a hunter shot triggered by LEAVE is resolved. */
  hunterReturn?: { phase: Phase; deadline: number | null; done: string[] } | null;
  winner: Winner;
  log: LogEvent[];
}

export type Action =
  | { type: "GUARD"; actor: string; target: string | null }
  | { type: "SEER"; actor: string; target: string | null }
  | { type: "WOLF_VOTE"; actor: string; target: string }
  | { type: "WITCH"; actor: string; save: boolean; poison: string | null }
  | { type: "VOTE"; actor: string; target: string | null }
  | { type: "HUNTER_SHOOT"; actor: string; target: string }
  | { type: "LEAVE"; actor: string }
  | { type: "TIMEOUT" };

export type ErrorCode =
  | "game_over" | "wrong_phase" | "not_allowed" | "already_acted"
  | "invalid_target" | "potion_unavailable" | "too_early";

export type Result = { ok: true; state: GameState } | { ok: false; error: ErrorCode };

/* ───────────── Helpers ───────────── */

const aliveIds = (s: GameState): string[] => s.players.filter(p => p.alive).map(p => p.id);
const find = (s: GameState, id: string): Player | undefined => s.players.find(p => p.id === id);
const living = (s: GameState, id: string): Player | undefined => {
  const p = find(s, id);
  return p && p.alive ? p : undefined;
};
const teamOf = (role: Role): Team => (role === "wolf" ? "wolves" : "village");
const isNight = (p: Phase): boolean => p.startsWith("NIGHT_");

function duration(s: GameState, phase: Phase): number | null {
  const c = s.settings;
  switch (phase) {
    case "NIGHT_GUARD": case "NIGHT_SEER": case "NIGHT_WOLVES": case "NIGHT_WITCH": return c.nightStepMs;
    case "DAWN": return c.dawnMs;
    case "DISCUSSION": return c.discussionMs;
    case "VOTE": case "REVOTE": return c.voteMs;
    case "HUNTER_SHOT": return c.hunterMs;
    default: return null;
  }
}

function enter(s: GameState, phase: Phase, now: number): void {
  s.phase = phase;
  const d = duration(s, phase);
  s.deadline = d === null ? null : now + d;
  s.done = [];
  if (phase === "NIGHT_GUARD") {
    s.guard.target = null; s.wolfVotes = {}; s.wolfTarget = null;
    s.witch.save = false; s.witch.poison = null;
  }
  if (phase === "VOTE") { s.votes = {}; s.tied = []; }
  if (phase === "REVOTE") s.votes = {};
}

function kill(s: GameState, id: string, reason: "night" | "execution" | "hunter" | "left"): void {
  const p = living(s, id);
  if (!p) return;
  p.alive = false;
  s.log.push({ kind: "death", id: p.id, role: p.role, reason });
  if (p.role === "hunter") s.hunterQueue.push(p.id);
}

function gameOver(s: GameState, winner: Team): void {
  s.winner = winner; s.phase = "GAME_OVER"; s.deadline = null; s.done = [];
  s.log.push({ kind: "game_over", winner });
}

const winnerNow = (s: GameState): Winner =>
  getWinner(s.players.filter(p => p.alive).map(p => p.role));

/** Runs after any deaths: hunter shots first, then the win check, then the next phase. */
function settle(s: GameState, now: number): void {
  if (s.hunterQueue.length > 0) { enter(s, "HUNTER_SHOT", now); return; }
  const w = winnerNow(s);
  if (w) { gameOver(s, w); return; }
  if (s.hunterReturn) {
    const saved = s.hunterReturn;
    s.hunterReturn = null;
    s.phase = saved.phase;
    s.deadline = saved.deadline;
    s.done = saved.done;
    if ((s.phase === "VOTE" || s.phase === "REVOTE") && allVoted(s)) tally(s, now);
    return;
  }
  const next = s.resume;
  s.resume = null;
  if (next === "DAWN") enter(s, "DAWN", now);
  else if (next === "NIGHT") { s.night += 1; enter(s, "NIGHT_GUARD", now); }
}

function endNight(s: GameState, now: number): void {
  const wt = s.wolfTarget;
  const out = resolveNightOutcome({
    wolfTargetId: wt,
    guardedPlayerId: s.guard.target,
    witchSaveTargetId: s.witch.save ? wt : null,
    witchPoisonTargetId: s.witch.poison
  });
  const dead = [...new Set([out.victimId, out.poisonedPlayerId])]
    .filter((id): id is string => id !== null && living(s, id) !== undefined);
  s.guard.last = s.guard.target;
  s.log.push({ kind: "dawn", night: s.night, peaceful: dead.length === 0 });
  for (const id of dead) kill(s, id, "night");
  s.resume = "DAWN";
  settle(s, now);
}

function tally(s: GameState, now: number): void {
  const alive = aliveIds(s);
  const valid: Record<string, string> = {};
  for (const [voter, target] of Object.entries(s.votes)) {
    if (alive.includes(voter) && alive.includes(target)) valid[voter] = target;
  }
  const r = resolveVote(valid, alive);
  if (r.executedPlayerId) {
    s.resume = "NIGHT";
    kill(s, r.executedPlayerId, "execution");
    settle(s, now);
  } else if (r.tiedPlayerIds.length > 1 && s.phase === "VOTE") {
    s.tied = r.tiedPlayerIds;
    s.log.push({ kind: "revote", candidates: [...s.tied] });
    enter(s, "REVOTE", now);
  } else {
    s.log.push({ kind: "no_execution" });
    s.resume = "NIGHT";
    settle(s, now);
  }
}

const allVoted = (s: GameState): boolean => aliveIds(s).every(id => s.done.includes(id));

/* ───────────── Public API ───────────── */

export function createGame(input: {
  players: { id: string; name: string }[];
  now: number;
  rng?: () => number;
  settings?: Partial<Settings>;
}): GameState {
  const ids = new Set(input.players.map(p => p.id));
  if (ids.size !== input.players.length) throw new Error("Duplicate player ids.");
  const roles = assignRoles(input.players.length, input.rng);
  const s: GameState = {
    settings: { ...DEFAULT_SETTINGS, ...input.settings },
    phase: "NIGHT_GUARD", night: 1, deadline: null,
    players: input.players.map((p, i) => ({ id: p.id, name: p.name, role: roles[i]!, alive: true })),
    done: [], guard: { target: null, last: null }, seerChecks: [],
    wolfVotes: {}, wolfTarget: null,
    witch: { saveUsed: false, poisonUsed: false, save: false, poison: null },
    votes: {}, tied: [], hunterQueue: [], resume: null, winner: null, log: []
  };
  enter(s, "NIGHT_GUARD", input.now);
  return s;
}

export function applyAction(state: GameState, action: Action, now: number): Result {
  if (state.phase === "GAME_OVER") return { ok: false, error: "game_over" };
  const s = structuredClone(state);
  const error = handle(s, action, now);
  return error ? { ok: false, error } : { ok: true, state: s };
}

function handle(s: GameState, a: Action, now: number): ErrorCode | null {
  switch (a.type) {
    case "GUARD": {
      if (s.phase !== "NIGHT_GUARD") return "wrong_phase";
      const p = living(s, a.actor);
      if (!p || p.role !== "guard") return "not_allowed";
      if (s.done.includes(p.id)) return "already_acted";
      if (a.target !== null && !canGuardTarget(a.target, s.guard.last, aliveIds(s))) return "invalid_target";
      s.guard.target = a.target; s.done.push(p.id);
      return null;
    }
    case "SEER": {
      if (s.phase !== "NIGHT_SEER") return "wrong_phase";
      const p = living(s, a.actor);
      if (!p || p.role !== "seer") return "not_allowed";
      if (s.done.includes(p.id)) return "already_acted";
      if (a.target !== null) {
        const t = living(s, a.target);
        if (!t || t.id === p.id) return "invalid_target";
        s.seerChecks.push({ night: s.night, target: t.id, team: teamOf(t.role) });
      }
      s.done.push(p.id);
      return null;
    }
    case "WOLF_VOTE": {
      if (s.phase !== "NIGHT_WOLVES") return "wrong_phase";
      const p = living(s, a.actor);
      if (!p || p.role !== "wolf") return "not_allowed";
      const t = living(s, a.target);
      if (!t || t.role === "wolf") return "invalid_target";
      s.wolfVotes[p.id] = t.id;
      return null;
    }
    case "WITCH": {
      if (s.phase !== "NIGHT_WITCH") return "wrong_phase";
      const p = living(s, a.actor);
      if (!p || p.role !== "witch") return "not_allowed";
      if (s.done.includes(p.id)) return "already_acted";
      if (a.save && (s.witch.saveUsed || s.wolfTarget === null)) return "potion_unavailable";
      if (a.poison !== null) {
        if (s.witch.poisonUsed) return "potion_unavailable";
        const t = living(s, a.poison);
        if (!t || t.id === p.id) return "invalid_target";
      }
      if (a.save) { s.witch.save = true; s.witch.saveUsed = true; }
      if (a.poison !== null) { s.witch.poison = a.poison; s.witch.poisonUsed = true; }
      s.done.push(p.id);
      return null;
    }
    case "VOTE": {
      if (s.phase !== "VOTE" && s.phase !== "REVOTE") return "wrong_phase";
      const p = living(s, a.actor);
      if (!p) return "not_allowed";
      if (a.target !== null) {
        if (a.target === p.id || !living(s, a.target)) return "invalid_target";
        if (s.phase === "REVOTE" && !s.tied.includes(a.target)) return "invalid_target";
        s.votes[p.id] = a.target;
      } else delete s.votes[p.id];
      if (!s.done.includes(p.id)) s.done.push(p.id);
      if (allVoted(s)) tally(s, now);
      return null;
    }
    case "HUNTER_SHOOT": {
      if (s.phase !== "HUNTER_SHOT") return "wrong_phase";
      if (s.hunterQueue[0] !== a.actor) return "not_allowed";
      const t = living(s, a.target);
      if (!t || t.id === a.actor) return "invalid_target";
      s.hunterQueue.shift();
      kill(s, t.id, "hunter");
      settle(s, now);
      return null;
    }
    case "LEAVE": {
      const p = living(s, a.actor);
      if (!p) return "not_allowed";
      const startsHunterShot = p.role === "hunter" && s.phase !== "HUNTER_SHOT" && s.hunterQueue.length === 0;
      if (startsHunterShot) {
        s.hunterReturn = { phase: s.phase, deadline: s.deadline, done: [...s.done] };
      }
      kill(s, p.id, "left");
      if (startsHunterShot && s.hunterQueue.length > 0) enter(s, "HUNTER_SHOT", now);
      if (s.phase === "VOTE" || s.phase === "REVOTE") {
        if (allVoted(s)) tally(s, now);
      }
      if (s.phase !== "GAME_OVER" && s.hunterQueue.length === 0) {
        const w = winnerNow(s);
        if (w) gameOver(s, w);
      }
      return null;
    }
    case "TIMEOUT": {
      if (s.deadline === null || now < s.deadline) return "too_early";
      switch (s.phase) {
        case "NIGHT_GUARD": enter(s, "NIGHT_SEER", now); break;
        case "NIGHT_SEER": enter(s, "NIGHT_WOLVES", now); break;
        case "NIGHT_WOLVES": {
          const wolves = s.players.filter(p => p.alive && p.role === "wolf").map(p => p.id);
          s.wolfTarget = resolveVote(s.wolfVotes, wolves).executedPlayerId;
          enter(s, "NIGHT_WITCH", now);
          break;
        }
        case "NIGHT_WITCH": endNight(s, now); break;
        case "DAWN": enter(s, "DISCUSSION", now); break;
        case "DISCUSSION": enter(s, "VOTE", now); break;
        case "VOTE": case "REVOTE": tally(s, now); break;
        case "HUNTER_SHOT": {
          const id = s.hunterQueue.shift();
          if (id) s.log.push({ kind: "hunter_skipped", id });
          settle(s, now);
          break;
        }
        default: return "wrong_phase";
      }
      return null;
    }
  }
}

/* ───────────── Per-player projection (the only thing sent to a client) ───────────── */

export type Prompt =
  | { kind: "sleep" }
  | { kind: "guard"; done: boolean; targets: string[] }
  | { kind: "seer"; done: boolean; targets: string[] }
  | { kind: "wolves"; targets: string[]; teammateVotes: Record<string, string> }
  | { kind: "witch"; done: boolean; victim: string | null; canSave: boolean; canPoison: boolean; poisonTargets: string[] }
  | { kind: "vote"; done: boolean; targets: string[] }
  | { kind: "hunter"; targets: string[] };

export interface PlayerView {
  phase: "NIGHT" | Exclude<Phase, `NIGHT_${string}`>;
  night: number;
  deadline: number | null;
  winner: Winner;
  me: { id: string; role: Role; alive: boolean } | null;
  players: { id: string; name: string; alive: boolean; role: Role | null }[];
  prompt: Prompt | null;
  myVote: string | null;
  votes: Record<string, string> | null;
  seerChecks: { night: number; target: string; team: Team }[] | null;
  log: LogEvent[];
}

export function viewFor(s: GameState, viewerId: string): PlayerView {
  const me = find(s, viewerId);
  const over = s.phase === "GAME_OVER";
  const aliveWolf = me?.alive === true && me.role === "wolf";
  const alive = aliveIds(s);

  const players = s.players.map(p => ({
    id: p.id, name: p.name, alive: p.alive,
    role: !p.alive || over || p.id === viewerId || (aliveWolf && p.role === "wolf") ? p.role : null
  }));

  let prompt: Prompt | null = null;
  if (me) {
    const done = s.done.includes(me.id);
    if (isNight(s.phase) && me.alive) {
      prompt = { kind: "sleep" };
      if (s.phase === "NIGHT_GUARD" && me.role === "guard") {
        prompt = { kind: "guard", done, targets: alive.filter(id => canGuardTarget(id, s.guard.last, alive)) };
      } else if (s.phase === "NIGHT_SEER" && me.role === "seer") {
        prompt = { kind: "seer", done, targets: alive.filter(id => id !== me.id) };
      } else if (s.phase === "NIGHT_WOLVES" && me.role === "wolf") {
        const teammateVotes: Record<string, string> = {};
        for (const [w, t] of Object.entries(s.wolfVotes)) if (w !== me.id) teammateVotes[w] = t;
        prompt = {
          kind: "wolves", teammateVotes,
          targets: s.players.filter(p => p.alive && p.role !== "wolf").map(p => p.id)
        };
      } else if (s.phase === "NIGHT_WITCH" && me.role === "witch") {
        prompt = {
          kind: "witch", done, victim: s.wolfTarget,
          canSave: !s.witch.saveUsed && s.wolfTarget !== null,
          canPoison: !s.witch.poisonUsed,
          poisonTargets: alive.filter(id => id !== me.id)
        };
      }
    } else if ((s.phase === "VOTE" || s.phase === "REVOTE") && me.alive) {
      const pool = s.phase === "REVOTE" ? s.tied : alive;
      prompt = { kind: "vote", done, targets: pool.filter(id => id !== me.id) };
    } else if (s.phase === "HUNTER_SHOT" && s.hunterQueue[0] === me.id) {
      prompt = { kind: "hunter", targets: alive.filter(id => id !== me.id) };
    }
  }

  const voting = s.phase === "VOTE" || s.phase === "REVOTE";
  return {
    phase: isNight(s.phase) ? "NIGHT" : (s.phase as PlayerView["phase"]),
    night: s.night,
    deadline: s.deadline,
    winner: s.winner,
    me: me ? { id: me.id, role: me.role, alive: me.alive } : null,
    players,
    prompt,
    myVote: me && voting ? (s.votes[me.id] ?? null) : null,
    votes: voting && s.settings.publicVotes ? { ...s.votes } : null,
    seerChecks: me?.role === "seer" ? s.seerChecks.map(c => ({ ...c })) : null,
    log: s.log.map(e => ({ ...e }))
  };
}
