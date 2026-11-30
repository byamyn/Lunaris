import { describe, expect, it } from "vitest";
import {
  assignRoles, canGuardTarget, createRoleDeck, getRoleDistribution, getWinner,
  resolveNightOutcome, resolveVote
} from "./rules.js";

describe("fixed role distribution", () => {
  it.each(Array.from({ length: 13 }, (_, i) => i + 6))("creates exactly %i roles", count => {
    expect(createRoleDeck(count)).toHaveLength(count);
    expect(Object.values(getRoleDistribution(count)).reduce((a, b) => a + b, 0)).toBe(count);
  });

  it("rejects unsupported player counts", () => {
    expect(() => assignRoles(5)).toThrow(RangeError);
    expect(() => assignRoles(19)).toThrow(RangeError);
  });

  it("assigns every role exactly once per deck", () => {
    const roles = assignRoles(8, () => 0.5);
    expect(roles).toHaveLength(8);
    expect(roles.filter(role => role === "seer")).toHaveLength(1);
    expect(roles.filter(role => role === "witch")).toHaveLength(1);
  });
});

describe("win conditions", () => {
  it("awards the village victory when the last wolf dies", () => {
    expect(getWinner(["villager", "seer", "witch"])).toBe("village");
  });
  it("awards wolves parity", () => {
    expect(getWinner(["wolf", "wolf", "villager", "seer"])).toBe("wolves");
  });
  it("continues while the village outnumbers wolves", () => {
    expect(getWinner(["wolf", "villager", "seer"])).toBeNull();
  });
});

describe("voting", () => {
  it("executes a unique leader", () => {
    expect(resolveVote({ a: "x", b: "x", c: "y" }, ["a", "b", "c"])).toEqual({
      executedPlayerId: "x", tiedPlayerIds: []
    });
  });
  it("returns tied players without executing anyone", () => {
    expect(resolveVote({ a: "x", b: "y" }, ["a", "b"])).toEqual({
      executedPlayerId: null, tiedPlayerIds: ["x", "y"]
    });
  });
});

describe("night actions", () => {
  it("guard protection blocks only the wolf attack", () => {
    expect(resolveNightOutcome({
      wolfTargetId: "a", guardedPlayerId: "a",
      witchSaveTargetId: null, witchPoisonTargetId: "b"
    })).toEqual({ victimId: null, poisonedPlayerId: "b" });
  });
  it("witch can save the wolf target", () => {
    expect(resolveNightOutcome({
      wolfTargetId: "a", guardedPlayerId: null,
      witchSaveTargetId: "a", witchPoisonTargetId: null
    }).victimId).toBeNull();
  });
  it("guard cannot protect the same player on consecutive nights", () => {
    expect(canGuardTarget("a", "a", ["a", "b"])).toBe(false);
    expect(canGuardTarget("b", "a", ["a", "b"])).toBe(true);
  });
});
