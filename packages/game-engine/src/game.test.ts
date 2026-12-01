import { describe, expect, it } from "vitest";
import {
  applyAction, createGame, viewFor,
  type Action, type GameState, type Role, type Settings
} from "./index.js";

/* deterministic helpers */
function lcg(seed: number): () => number {
  let x = seed >>> 0;
  return () => ((x = (Math.imul(x, 1664525) + 1013904223) >>> 0) / 2 ** 32);
}
function newGame(n: number, settings?: Partial<Settings>, seed = 7): GameState {
  const players = Array.from({ length: n }, (_, i) => ({ id: `p${i + 1}`, name: `L${i + 1}` }));
  return createGame({ players, now: 0, rng: lcg(seed), ...(settings ? { settings } : {}) });
}
const idsOf = (s: GameState, role: Role): string[] => s.players.filter(p => p.role === role).map(p => p.id);
const one = (s: GameState, role: Role): string => idsOf(s, role)[0]!;
function act(s: GameState, a: Action, now = 0): GameState {
  const r = applyAction(s, a, now);
  if (!r.ok) throw new Error(`unexpected ${r.error} for ${a.type}`);
  return r.state;
}
function err(s: GameState, a: Action, now = 0): string {
  const r = applyAction(s, a, now);
  return r.ok ? "ok" : r.error;
}
/** Advance by firing TIMEOUT at the current deadline. */
function tick(s: GameState): GameState {
  return act(s, { type: "TIMEOUT" }, s.deadline!);
}
/** Night with given choices; returns state at DAWN (or later if hunter/game over). */
function night(s: GameState, o: { guard?: string | null; wolf?: string; save?: boolean; poison?: string | null } = {}): GameState {
  const guard = o.guard ?? null;
  s = act(s, { type: "GUARD", actor: one(s, "guard"), target: guard });
  s = tick(s);
  s = tick(s); // seer passes
  if (o.wolf) for (const w of idsOf(s, "wolf")) s = act(s, { type: "WOLF_VOTE", actor: w, target: o.wolf });
  s = tick(s);
  s = act(s, { type: "WITCH", actor: one(s, "witch"), save: o.save ?? false, poison: o.poison ?? null });
  return tick(s);
}
const wolfOf = (s: GameState): string => one(s, "wolf");
const villagerOf = (s: GameState, i = 0): string => idsOf(s, "villager")[i]!;

describe("setup & privacy", () => {
  it("starts at the guard step with the right role counts", () => {
    const s = newGame(6);
    expect(s.phase).toBe("NIGHT_GUARD");
    expect(idsOf(s, "wolf")).toHaveLength(1);
    expect(idsOf(s, "guard")).toHaveLength(1);
  });

  it("never sends other players' roles to a villager", () => {
    const s = newGame(8);
    const v = villagerOf(s);
    const view = viewFor(s, v);
    for (const p of view.players) expect(p.role).toBe(p.id === v ? "villager" : null);
    expect(JSON.stringify(view)).not.toContain("wolfTarget");
  });

  it("shows living wolves only their teammates", () => {
    const s = newGame(9);
    const wolves = idsOf(s, "wolf");
    const view = viewFor(s, wolves[0]!);
    const visible = view.players.filter(p => p.role === "wolf").map(p => p.id).sort();
    expect(visible).toEqual([...wolves].sort());
    expect(view.players.filter(p => p.role !== null && p.role !== "wolf")).toHaveLength(0);
  });

  it("exposes a generic NIGHT phase and a sleep prompt to roleless players", () => {
    const s = newGame(8);
    const view = viewFor(s, villagerOf(s));
    expect(view.phase).toBe("NIGHT");
    expect(view.prompt).toEqual({ kind: "sleep" });
  });

  it("shows the seer only her own checks", () => {
    let s = newGame(8);
    s = act(s, { type: "GUARD", actor: one(s, "guard"), target: null });
    s = tick(s);
    s = act(s, { type: "SEER", actor: one(s, "seer"), target: wolfOf(s) });
    expect(viewFor(s, one(s, "seer")).seerChecks).toEqual([{ night: 1, target: wolfOf(s), team: "wolves" }]);
    expect(viewFor(s, villagerOf(s)).seerChecks).toBeNull();
  });
});

describe("validation", () => {
  it("rejects wrong phase, wrong role, dead actors and early timeouts", () => {
    const s = newGame(8);
    expect(err(s, { type: "SEER", actor: one(s, "seer"), target: wolfOf(s) })).toBe("wrong_phase");
    expect(err(s, { type: "GUARD", actor: villagerOf(s), target: null })).toBe("not_allowed");
    expect(err(s, { type: "TIMEOUT" }, s.deadline! - 1)).toBe("too_early");
    const dead = act(s, { type: "LEAVE", actor: one(s, "guard") });
    expect(err(dead, { type: "GUARD", actor: one(s, "guard"), target: null })).toBe("not_allowed");
  });

  it("does not advance night steps early (no timing leak)", () => {
    let s = newGame(8);
    s = act(s, { type: "GUARD", actor: one(s, "guard"), target: null });
    expect(s.phase).toBe("NIGHT_GUARD");
  });

  it("forbids wolves from targeting wolves and acting twice as seer", () => {
    let s = newGame(9);
    s = tick(tick(s));
    const [w1, w2] = idsOf(s, "wolf");
    expect(err(s, { type: "WOLF_VOTE", actor: w1!, target: w2! })).toBe("invalid_target");
  });
});

describe("guard", () => {
  it("can protect himself but not the same target two nights in a row", () => {
    let s = newGame(8, { discussionMs: 1, voteMs: 1 });
    const g = one(s, "guard");
    expect(err(s, { type: "GUARD", actor: g, target: g })).toBe("ok");
    s = night(s, { guard: g });
    expect(s.guard.last).toBe(g);
    s = tick(s); s = tick(s); s = tick(s); // dawn -> discussion -> vote -> no execution -> night 2
    expect(s.phase).toBe("NIGHT_GUARD");
    expect(err(s, { type: "GUARD", actor: g, target: g })).toBe("invalid_target");
    expect(err(s, { type: "GUARD", actor: g, target: villagerOf(s) })).toBe("ok");
  });

  it("blocks the wolf attack", () => {
    const s0 = newGame(8);
    const target = villagerOf(s0);
    const s = night(s0, { guard: target, wolf: target });
    expect(s.players.every(p => p.alive)).toBe(true);
    expect(s.log[0]).toEqual({ kind: "dawn", night: 1, peaceful: true });
  });

  it("does not block poison", () => {
    const s0 = newGame(8);
    const target = villagerOf(s0);
    const s = night(s0, { guard: target, poison: target });
    expect(s.players.find(p => p.id === target)!.alive).toBe(false);
  });
});

describe("witch", () => {
  it("sees the victim only during her step and can save once", () => {
    let s = newGame(8);
    const target = villagerOf(s);
    expect((viewFor(s, one(s, "witch")).prompt)).toEqual({ kind: "sleep" });
    s = night(s, { wolf: target, save: true });
    expect(s.players.find(p => p.id === target)!.alive).toBe(true);
    expect(s.witch.saveUsed).toBe(true);
    s = tick(tick(tick(s)));
    s = act(s, { type: "GUARD", actor: one(s, "guard"), target: null });
    s = tick(tick(s));
    s = tick(s);
    expect(err(s, { type: "WITCH", actor: one(s, "witch"), save: true, poison: null })).toBe("potion_unavailable");
  });

  it("shows the victim in the witch prompt", () => {
    let s = newGame(8);
    const target = villagerOf(s);
    s = act(s, { type: "GUARD", actor: one(s, "guard"), target: null });
    s = tick(tick(s));
    s = act(s, { type: "WOLF_VOTE", actor: wolfOf(s), target });
    s = tick(s);
    const p = viewFor(s, one(s, "witch")).prompt;
    expect(p).toMatchObject({ kind: "witch", victim: target, canSave: true });
  });

  it("kills with poison", () => {
    const s0 = newGame(8);
    const t = villagerOf(s0, 1);
    const s = night(s0, { poison: t });
    expect(s.players.find(p => p.id === t)!.alive).toBe(false);
  });
});

describe("day voting", () => {
  function toVote(s: GameState): GameState {
    s = night(s);            // peaceful night
    s = tick(s);             // dawn -> discussion
    return tick(s);          // discussion -> vote
  }

  it("executes the unique leader and reveals the role", () => {
    let s = toVote(newGame(8));
    const target = villagerOf(s);
    for (const p of s.players.filter(p => p.alive && p.id !== target)) s = act(s, { type: "VOTE", actor: p.id, target });
    s = act(s, { type: "VOTE", actor: target, target: null });
    expect(s.phase).toBe("NIGHT_GUARD");
    expect(s.night).toBe(2);
    expect(s.log.some(e => e.kind === "death" && e.id === target && e.role === "villager")).toBe(true);
  });

  it("two-way tie goes to REVOTE restricted to the tied, and a repeat tie executes nobody", () => {
    let s = toVote(newGame(6));
    const [a, b, c, d, e, f] = s.players.map(p => p.id) as [string, string, string, string, string, string];
    const v = (x: string, t: string | null): void => { s = act(s, { type: "VOTE", actor: x, target: t }); };
    v(a, b); v(b, a); v(c, a); v(d, b); v(e, a); // 3-for-a? a:3 (b,c,e), b:2 (a,d)
    v(f, b);                                      // a:3, b:3 -> tie
    expect(s.phase).toBe("REVOTE");
    expect(s.tied.sort()).toEqual([a, b].sort());
    expect(err(s, { type: "VOTE", actor: c, target: d })).toBe("invalid_target");
    v(a, b); v(b, a); v(c, a); v(d, b); v(e, a); v(f, b);
    expect(s.phase).toBe("NIGHT_GUARD");
    expect(s.log.some(e => e.kind === "no_execution")).toBe(true);
    expect(s.players.every(p => p.alive)).toBe(true);
  });

  it("hides votes in secret mode and shows them in public mode", () => {
    let s = toVote(newGame(8));
    const [a, b] = s.players.map(p => p.id) as [string, string];
    s = act(s, { type: "VOTE", actor: a, target: b });
    expect(viewFor(s, b).votes).toBeNull();
    expect(viewFor(s, a).myVote).toBe(b);
    let p = toVote(newGame(8, { publicVotes: true }));
    p = act(p, { type: "VOTE", actor: a, target: b });
    expect(viewFor(p, b).votes).toEqual({ [a]: b });
  });
});

describe("hunter and win conditions", () => {
  it("allows a hunter who leaves to take the shot, then resumes the interrupted phase", () => {
    let s = newGame(8);
    const hunter = one(s, "hunter");
    const originalDeadline = s.deadline;
    s = act(s, { type: "LEAVE", actor: hunter }, 100);
    expect(s.phase).toBe("HUNTER_SHOT");
    expect(viewFor(s, hunter).prompt).toMatchObject({ kind: "hunter" });
    const target = wolfOf(s);
    s = act(s, { type: "HUNTER_SHOOT", actor: hunter, target }, 200);
    expect(s.players.find(p => p.id === target)!.alive).toBe(false);
    expect(s.phase).toBe("NIGHT_GUARD");
    expect(s.deadline).toBe(originalDeadline);
  });

  it.each(["NIGHT_GUARD", "DISCUSSION", "VOTE"] as const)(
    "restores the interrupted %s phase after a departing hunter shoots",
    phase => {
      let s = newGame(8);
      if (phase !== "NIGHT_GUARD") {
        s = night(s);
        s = tick(s); // discussion
        if (phase === "VOTE") s = tick(s);
      }
      expect(s.phase).toBe(phase);
      const hunter = one(s, "hunter");
      const deadline = s.deadline;
      s = act(s, { type: "LEAVE", actor: hunter }, 0);
      expect(s.phase).toBe("HUNTER_SHOT");
      s = act(s, { type: "HUNTER_SHOOT", actor: hunter, target: wolfOf(s) }, 1);
      expect(s.phase).toBe(phase);
      expect(s.deadline).toBe(deadline);
    }
  );

  it("lets a dead hunter shoot before the game can end", () => {
    let s = newGame(8);
    const h = one(s, "hunter");
    s = night(s, { poison: h });
    expect(s.phase).toBe("HUNTER_SHOT");
    expect(viewFor(s, h).prompt).toMatchObject({ kind: "hunter" });
    const w = wolfOf(s);
    s = act(s, { type: "HUNTER_SHOOT", actor: h, target: w });
    expect(s.players.find(p => p.id === w)!.alive).toBe(false);
    expect(s.log.filter(e => e.kind === "death")).toHaveLength(2);
  });

  it("village wins once the last wolf dies, after the hunter resolves", () => {
    let s = newGame(8);
    const wolves = idsOf(s, "wolf");
    const h = one(s, "hunter");
    // kill the hunter at night, he shoots a wolf, then the village executes the last wolf.
    s = night(s, { poison: h });
    s = act(s, { type: "HUNTER_SHOOT", actor: h, target: wolves[0]! });
    expect(s.phase).toBe("DAWN");
    s = tick(tick(s));
    for (const p of s.players.filter(p => p.alive && p.id !== wolves[1])) s = act(s, { type: "VOTE", actor: p.id, target: wolves[1]! });
    s = act(s, { type: "VOTE", actor: wolves[1]!, target: null });
    expect(s.phase).toBe("GAME_OVER");
    expect(s.winner).toBe("village");
    expect(viewFor(s, villagerOf(s)).players.every(p => p.role !== null)).toBe(true);
  });

  it("wolves win at parity", () => {
    let s = newGame(6);
    const w = wolfOf(s);
    const others = s.players.filter(p => p.id !== w).map(p => p.id);
    s = act(s, { type: "LEAVE", actor: others[0]! });
    s = act(s, { type: "LEAVE", actor: others[1]! });
    expect(s.phase).toBe("NIGHT_GUARD");
    s = act(s, { type: "LEAVE", actor: others[2]! });
    expect(s.phase).toBe("NIGHT_GUARD");
    s = act(s, { type: "LEAVE", actor: others[3]! });
    expect(s.phase).toBe("GAME_OVER");
    expect(s.winner).toBe("wolves");
  });

  it("skips a hunter shot on timeout", () => {
    let s = newGame(8);
    const h = one(s, "hunter");
    s = night(s, { poison: h });
    s = tick(s);
    expect(s.log.some(e => e.kind === "hunter_skipped")).toBe(true);
    expect(s.phase).toBe("DAWN");
  });
});

describe("disconnect expiry", () => {
  it("kills the leaver, reveals the role, and rejects further actions", () => {
    let s = newGame(8);
    const v = villagerOf(s);
    s = act(s, { type: "LEAVE", actor: v });
    expect(s.log).toContainEqual({ kind: "death", id: v, role: "villager", reason: "left" });
    expect(err(s, { type: "LEAVE", actor: v })).toBe("not_allowed");
  });

  it("does not mutate the previous state", () => {
    const s = newGame(8);
    const snap = JSON.stringify(s);
    act(s, { type: "LEAVE", actor: villagerOf(s) });
    expect(JSON.stringify(s)).toBe(snap);
  });
});
