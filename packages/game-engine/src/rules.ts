export type Role = "wolf" | "villager" | "seer" | "witch" | "hunter" | "guard";
export type Team = "village" | "wolves";
export type Winner = Team | null;

export interface RoleDistribution {
  wolves: number;
  villagers: number;
  seer: number;
  witch: number;
  hunter: number;
  guard: number;
}

export const FIXED_ROLE_DISTRIBUTION: Readonly<Record<number, RoleDistribution>> = {
  6:  { wolves: 1, villagers: 2, seer: 1, witch: 1, hunter: 0, guard: 1 },
  7:  { wolves: 2, villagers: 2, seer: 1, witch: 1, hunter: 0, guard: 1 },
  8:  { wolves: 2, villagers: 2, seer: 1, witch: 1, hunter: 1, guard: 1 },
  9:  { wolves: 2, villagers: 3, seer: 1, witch: 1, hunter: 1, guard: 1 },
  10: { wolves: 2, villagers: 4, seer: 1, witch: 1, hunter: 1, guard: 1 },
  11: { wolves: 3, villagers: 4, seer: 1, witch: 1, hunter: 1, guard: 1 },
  12: { wolves: 3, villagers: 5, seer: 1, witch: 1, hunter: 1, guard: 1 },
  13: { wolves: 3, villagers: 6, seer: 1, witch: 1, hunter: 1, guard: 1 },
  14: { wolves: 3, villagers: 7, seer: 1, witch: 1, hunter: 1, guard: 1 },
  15: { wolves: 4, villagers: 7, seer: 1, witch: 1, hunter: 1, guard: 1 },
  16: { wolves: 4, villagers: 8, seer: 1, witch: 1, hunter: 1, guard: 1 },
  17: { wolves: 4, villagers: 9, seer: 1, witch: 1, hunter: 1, guard: 1 },
  18: { wolves: 4, villagers: 10, seer: 1, witch: 1, hunter: 1, guard: 1 }
};

export function getRoleDistribution(playerCount: number): RoleDistribution {
  const distribution = FIXED_ROLE_DISTRIBUTION[playerCount];
  if (!distribution) throw new RangeError("Lunaris supports 6 to 18 players.");
  const total = Object.values(distribution).reduce((sum, count) => sum + count, 0);
  if (total !== playerCount) throw new Error("Invalid fixed role distribution.");
  return { ...distribution };
}

export function createRoleDeck(playerCount: number): Role[] {
  const d = getRoleDistribution(playerCount);
  return [
    ...Array<Role>(d.wolves).fill("wolf"),
    ...Array<Role>(d.villagers).fill("villager"),
    ...Array<Role>(d.seer).fill("seer"),
    ...Array<Role>(d.witch).fill("witch"),
    ...Array<Role>(d.hunter).fill("hunter"),
    ...Array<Role>(d.guard).fill("guard")
  ];
}

export function shuffle<T>(items: readonly T[], random: () => number = Math.random): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j]!, result[i]!];
  }
  return result;
}

export function assignRoles(playerCount: number, random: () => number = Math.random): Role[] {
  return shuffle(createRoleDeck(playerCount), random);
}

export function getWinner(aliveRoles: readonly Role[]): Winner {
  const wolves = aliveRoles.filter(role => role === "wolf").length;
  if (wolves === 0) return "village";
  const village = aliveRoles.length - wolves;
  return wolves >= village ? "wolves" : null;
}

export interface VoteResolution {
  executedPlayerId: string | null;
  tiedPlayerIds: string[];
}

export function resolveVote(
  votes: Readonly<Record<string, string>>,
  eligibleVoters: readonly string[]
): VoteResolution {
  const counts = new Map<string, number>();
  for (const voterId of eligibleVoters) {
    const targetId = votes[voterId];
    if (targetId) counts.set(targetId, (counts.get(targetId) ?? 0) + 1);
  }
  if (counts.size === 0) return { executedPlayerId: null, tiedPlayerIds: [] };
  const highest = Math.max(...counts.values());
  const leaders = [...counts.entries()].filter(([, count]) => count === highest).map(([id]) => id).sort();
  return leaders.length === 1
    ? { executedPlayerId: leaders[0]!, tiedPlayerIds: [] }
    : { executedPlayerId: null, tiedPlayerIds: leaders };
}

export interface NightOutcome {
  victimId: string | null;
  poisonedPlayerId: string | null;
}

export function resolveNightOutcome(input: {
  wolfTargetId: string | null;
  guardedPlayerId: string | null;
  witchSaveTargetId: string | null;
  witchPoisonTargetId: string | null;
}): NightOutcome {
  const protectedFromWolves = input.wolfTargetId !== null && input.wolfTargetId === input.guardedPlayerId;
  const saved = input.wolfTargetId !== null && input.wolfTargetId === input.witchSaveTargetId;
  return {
    victimId: protectedFromWolves || saved ? null : input.wolfTargetId,
    poisonedPlayerId: input.witchPoisonTargetId
  };
}

export function canGuardTarget(
  targetId: string,
  previousNightTargetId: string | null,
  alivePlayerIds: readonly string[]
): boolean {
  return alivePlayerIds.includes(targetId) && targetId !== previousNightTargetId;
}
