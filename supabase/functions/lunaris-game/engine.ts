/* Lunaris — pure game rules.
   No I/O and no Deno APIs: the Edge Function calls these functions and the unit tests
   (scripts/engine.test.mjs) run the very same code in Node. Every function returns a new game
   object and never mutates its input. Field names are backward compatible with games that are
   already stored in room_snapshots. */

export const NIGHT_ORDER = ["guardian", "wolf", "witch", "seer"];
export const TIMING = {
  dayMs: 75000, resultMs: 4000, blackMs: 5000,
  turnMs: 15000, botTurnMs: 4000, hunterMs: 15000
};
export const FOREVER = Number.MAX_SAFE_INTEGER;

export function defaultRng(): number {
  const bytes = new Uint32Array(1);
  crypto.getRandomValues(bytes);
  return bytes[0] / 4294967296;
}
export const pick = (items: any[], rng: () => number = defaultRng) =>
  items.length ? items[Math.floor(rng() * items.length)] : null;
export function shuffle<T>(items: T[], rng: () => number = defaultRng): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
const clampSeconds = (value: unknown, min: number, max: number, fallback: number) =>
  Math.max(min, Math.min(max, Number(value) || fallback));
export const discussionMs = (settings: any) => clampSeconds(settings?.discussionSec, 30, 300, 120) * 1000;
export const voteMs = (settings: any) => clampSeconds(settings?.voteSec, 15, 120, 45) * 1000;

export const isAlive = (player: any) => player.alive !== false;
const has = (object: any, key: string) => Object.prototype.hasOwnProperty.call(object || {}, key);

/* ---------- Setup ---------- */
export function roleSet(count: number, rng: () => number = defaultRng): string[] {
  const wolves = count <= 6 ? 1 : count <= 11 ? 2 : count <= 15 ? 3 : 4;
  const roles: string[] = Array.from({ length: wolves }, () => "wolf");
  roles.push("guardian", "seer");
  if (count >= 8) roles.push("witch");
  if (count >= 9) roles.push("hunter");
  while (roles.length < count) roles.push("villager");
  return shuffle(roles, rng);
}

export function createGame(members: any[], now: number, rng: () => number = defaultRng) {
  const roles = roleSet(members.length, rng);
  return {
    status: "active", phase: "day", day: 1, deadline: now + TIMING.dayMs, startedAt: now,
    players: members.map((m: any, index: number) => ({
      userId: m.id, name: m.name, seat: m.seat, characterKey: m.characterKey,
      role: roles[index], alive: true, isBot: !!m.isBot
    })),
    votes: {}, nightActions: {}, events: []
  };
}

/* ---------- Win conditions ---------- */
export function winnerOf(players: any[]): "villagers" | "wolves" | null {
  const alive = players.filter(isAlive);
  const wolves = alive.filter((p: any) => p.role === "wolf").length;
  if (wolves === 0) return "villagers";
  return wolves >= alive.length - wolves ? "wolves" : null;
}
function endGame(game: any, winner: string, now: number) {
  return { ...game, phase: "end", status: "finished", winner, endedAt: now, deadline: FOREVER, pendingHunterId: null };
}
function nextDay(game: any, now: number) {
  return {
    ...game, phase: "day", day: Number(game.day || 1) + 1, turnIndex: 0,
    votes: {}, revote: false, revoteCandidates: null, nightActions: {},
    pendingHunterId: null, resumePhase: undefined, deadline: now + TIMING.dayMs
  };
}

/* After somebody died: finish the match, give a dying hunter the last shot, or carry on (null).
   A hunter always shoots before wolves are declared winners, because the shot may change the result. */
function afterDeaths(game: any, players: any[], deadIds: string[], resume: string, now: number) {
  const winner = winnerOf(players);
  if (winner === "villagers") return endGame({ ...game, players }, winner, now);
  const hunter = players.find((p: any) => deadIds.includes(p.userId) && p.role === "hunter" && !p.hunterShot && !p.disconnected);
  if (hunter) {
    return { ...game, players, phase: "hunter", pendingHunterId: hunter.userId, resumePhase: resume, deadline: now + TIMING.hunterMs };
  }
  if (winner === "wolves") return endGame({ ...game, players }, winner, now);
  return null;
}
function resumeAfterHunter(game: any, players: any[], now: number) {
  const winner = winnerOf(players);
  const base = { ...game, players, pendingHunterId: null };
  if (winner) return endGame(base, winner, now);
  const next = game.resumePhase === "night_complete"
    ? nextDay(base, now)
    : { ...base, phase: "result", deadline: now + TIMING.resultMs, resumePhase: undefined };
  return next;
}

/* ---------- Voting ---------- */
export function voteCandidates(game: any): string[] {
  const alive = (game.players || []).filter(isAlive).map((p: any) => p.userId);
  if (game.revote && Array.isArray(game.revoteCandidates)) return alive.filter((id: string) => game.revoteCandidates.includes(id));
  return alive;
}
export function castVote(game: any, userId: string, targetId: string | null, now: number) {
  if (game.phase !== "vote") return { ok: false, error: "voting_not_open", status: 409 };
  if (now >= Number(game.deadline || 0)) return { ok: false, error: "vote_closed", status: 409 };
  const voter = (game.players || []).find((p: any) => p.userId === userId);
  if (!voter) return { ok: false, error: "not_a_room_member", status: 403 };
  if (!isAlive(voter)) return { ok: false, error: "player_eliminated", status: 403 };
  if (targetId === userId) return { ok: false, error: "cannot_vote_self", status: 400 };
  if (targetId && !voteCandidates(game).includes(targetId)) return { ok: false, error: "invalid_vote_target", status: 400 };
  if (has(game.votes, userId)) return { ok: false, error: "vote_already_cast", status: 409 };
  return { ok: true, game: { ...game, votes: { ...(game.votes || {}), [userId]: targetId } } };
}

function botVote(game: any, bot: any, rng: () => number) {
  const candidates = voteCandidates(game).filter((id: string) => id !== bot.userId);
  const byId = (id: string) => (game.players || []).find((p: any) => p.userId === id);
  if (bot.role === "wolf") return pick(candidates.filter((id: string) => byId(id)?.role !== "wolf"), rng);
  const known = game.seerResults?.[bot.userId];
  if (bot.role === "seer" && known?.result === "wolf" && candidates.includes(known.targetUserId)) return known.targetUserId;
  return pick(candidates, rng);
}

export function tallyVotes(game: any) {
  const alive = (game.players || []).filter(isAlive);
  const aliveIds = new Set(alive.map((p: any) => p.userId));
  const allowed = new Set(voteCandidates(game));
  const counts: Record<string, number> = {};
  for (const voter of alive) {
    const target = game.votes?.[voter.userId];
    if (target && target !== voter.userId && aliveIds.has(target) && allowed.has(target)) counts[target] = (counts[target] || 0) + 1;
  }
  const ranked = Object.entries(counts).sort((a, b) => b[1] - a[1]);
  if (!ranked.length) return { eliminatedId: null, tied: null, counts };
  const top = ranked[0][1];
  const leaders = ranked.filter(([, n]) => n === top).map(([id]) => id);
  return leaders.length === 1 ? { eliminatedId: leaders[0], tied: null, counts } : { eliminatedId: null, tied: leaders, counts };
}

function resolveVote(game: any, settings: any, now: number, rng: () => number) {
  const votes = { ...(game.votes || {}) };
  for (const bot of (game.players || []).filter((p: any) => isAlive(p) && p.isBot && !has(votes, p.userId))) {
    const target = botVote({ ...game, votes }, bot, rng);
    if (target) votes[bot.userId] = target;
  }
  const voted = { ...game, votes };
  const { eliminatedId, tied } = tallyVotes(voted);

  // A first-round tie sends only the tied players to a second vote; a second tie executes nobody.
  if (tied && !game.revote) {
    return {
      ...voted, phase: "vote", votes: {}, revote: true, revoteCandidates: tied,
      deadline: now + voteMs(settings),
      events: [...(game.events || []), { type: "revote", candidates: tied, day: game.day, at: now }]
    };
  }
  const players = (game.players || []).map((p: any) => eliminatedId && p.userId === eliminatedId ? { ...p, alive: false } : p);
  const eliminated = players.find((p: any) => p.userId === eliminatedId);
  const result = {
    ...voted, players, phase: "result", deadline: now + TIMING.resultMs, revote: false, revoteCandidates: null,
    events: [...(game.events || []), { type: "vote_result", eliminatedId, at: now }],
    lastResult: {
      type: "vote", eliminatedId, day: game.day, at: now,
      ...(settings?.revealRoles && eliminated ? { revealedRole: eliminated.role } : {})
    },
    lastVoteBreakdown: (game.players || []).map((p: any) => ({
      voterId: p.userId, voterName: p.name, targetId: votes[p.userId] || null,
      targetName: (game.players || []).find((t: any) => t.userId === votes[p.userId])?.name || null
    }))
  };
  return afterDeaths(result, players, eliminatedId ? [eliminatedId] : [], "result", now) || result;
}

/* ---------- Night ---------- */
export const turnRoleOf = (game: any) => game.phase === "hunter" ? "hunter" : (NIGHT_ORDER[Number(game.turnIndex || 0)] || null);
const holders = (game: any, role: string) => (game.players || []).filter((p: any) => isAlive(p) && p.role === role);

/* The next night turn (from `from`, inclusive) that still has a living holder, or -1. */
export function nextTurnIndex(game: any, from: number): number {
  for (let i = from; i < NIGHT_ORDER.length; i++) if (holders(game, NIGHT_ORDER[i]).length) return i;
  return -1;
}
export function turnDuration(game: any, index: number) {
  return holders(game, NIGHT_ORDER[index]).some((p: any) => !p.isBot) ? TIMING.turnMs : TIMING.botTurnMs;
}
export function witchStatus(game: any) {
  return {
    victimId: game.nightActions?.wolfTarget || null,
    healUsed: !!game.witchHealUsed,
    poisonUsed: !!game.witchPoisonUsed
  };
}

export function applyNightAction(game: any, userId: string, input: any, now: number) {
  if (game.phase !== "turn") return { ok: false, error: "night_turn_not_open", status: 409 };
  if (now >= Number(game.deadline || 0)) return { ok: false, error: "night_turn_expired", status: 409 };
  const actor = (game.players || []).find((p: any) => p.userId === userId);
  if (!actor) return { ok: false, error: "not_a_room_member", status: 403 };
  if (!isAlive(actor)) return { ok: false, error: "player_eliminated", status: 403 };
  const role = NIGHT_ORDER[Number(game.turnIndex || 0)];
  if (!role || actor.role !== role) return { ok: false, error: "not_your_night_turn", status: 403 };
  const actions = { ...(game.nightActions || {}) };
  if (role !== "wolf" && actions[role] !== undefined) return { ok: false, error: "night_action_already_set", status: 409 };
  const action = String(input?.action || "");
  const targetId = input?.targetUserId == null ? null : String(input.targetUserId);
  const target = targetId ? (game.players || []).find((p: any) => p.userId === targetId && isAlive(p)) : null;
  if (targetId && !target) return { ok: false, error: "invalid_action_target", status: 400 };
  let next: any = { ...game };

  if (role === "guardian") {
    if (action !== "protect" || !target || targetId === userId || targetId === game.lastGuardianTarget) return { ok: false, error: "invalid_guardian_action", status: 400 };
    actions.guardianTarget = targetId;
  } else if (role === "wolf") {
    if (action !== "kill" || !target || target.role === "wolf") return { ok: false, error: "invalid_wolf_action", status: 400 };
    if (has(actions.wolfVotes, userId)) return { ok: false, error: "night_action_already_set", status: 409 };
    actions.wolfVotes = { ...(actions.wolfVotes || {}), [userId]: targetId };
  } else if (role === "witch") {
    if (action === "heal") {
      if (!actions.wolfTarget || actions.witchHealed || game.witchHealUsed) return { ok: false, error: "heal_unavailable", status: 400 };
      actions.witchHealed = true;
      next.witchHealUsed = true;
    } else if (action === "poison") {
      if (!target || targetId === userId || game.witchPoisonUsed) return { ok: false, error: "poison_unavailable", status: 400 };
      actions.witchPoisonTarget = targetId;
      next.witchPoisonUsed = true;
    } else if (action !== "skip") return { ok: false, error: "invalid_witch_action", status: 400 };
  } else if (role === "seer") {
    if (action !== "inspect" || !target || targetId === userId) return { ok: false, error: "invalid_seer_action", status: 400 };
    next.seerResults = { ...(game.seerResults || {}), [userId]: { targetUserId: targetId, result: target.role === "wolf" ? "wolf" : "safe", day: game.day } };
  }
  if (role !== "wolf") actions[role] = { action, targetId, by: userId };
  next.nightActions = actions;
  return { ok: true, game: next };
}

function runBotTurn(game: any, role: string, rng: () => number) {
  const actions = { ...(game.nightActions || {}) };
  const next: any = { ...game };
  const alive = (game.players || []).filter(isAlive);
  for (const bot of alive.filter((p: any) => p.isBot && p.role === role)) {
    const others = alive.filter((p: any) => p.userId !== bot.userId);
    if (role === "guardian" && actions.guardianTarget === undefined) {
      const target = pick(others.filter((p: any) => p.userId !== game.lastGuardianTarget), rng);
      if (target) actions.guardianTarget = target.userId;
    } else if (role === "wolf") {
      const wolfVotes = { ...(actions.wolfVotes || {}) };
      if (!has(wolfVotes, bot.userId)) {
        const target = pick(others.filter((p: any) => p.role !== "wolf"), rng);
        if (target) wolfVotes[bot.userId] = target.userId;
      }
      actions.wolfVotes = wolfVotes;
    } else if (role === "witch" && actions.witch === undefined) {
      const canHeal = actions.wolfTarget && !actions.witchHealed && !game.witchHealUsed;
      if (canHeal && rng() < 0.7) {
        actions.witchHealed = true; next.witchHealUsed = true;
        actions.witch = { action: "heal", targetId: null, by: bot.userId };
      } else if (!game.witchPoisonUsed && Number(game.day || 1) >= 2 && rng() < 0.2) {
        const target = pick(others, rng);
        actions.witchPoisonTarget = target?.userId; next.witchPoisonUsed = !!target;
        actions.witch = { action: target ? "poison" : "skip", targetId: target?.userId || null, by: bot.userId };
      } else actions.witch = { action: "skip", targetId: null, by: bot.userId };
    } else if (role === "seer" && actions.seer === undefined) {
      const target = pick(others, rng);
      if (target) {
        actions.seer = { action: "inspect", targetId: target.userId, by: bot.userId };
        next.seerResults = { ...(next.seerResults || {}), [bot.userId]: { targetUserId: target.userId, result: target.role === "wolf" ? "wolf" : "safe", day: game.day } };
      }
    }
  }
  next.nightActions = actions;
  return next;
}

/* The wolves' victim: the most voted player; ties are broken at random instead of cancelling the kill. */
function wolfVictim(actions: any, rng: () => number) {
  const counts: Record<string, number> = {};
  Object.values(actions.wolfVotes || {}).forEach((t: any) => { if (t) counts[String(t)] = (counts[String(t)] || 0) + 1; });
  const top = Math.max(0, ...Object.values(counts));
  return top ? pick(Object.keys(counts).filter((id) => counts[id] === top), rng) : null;
}

function resolveNight(game: any, settings: any, now: number, rng: () => number) {
  const actions = game.nightActions || {};
  const killed = new Set<string>();
  if (actions.wolfTarget && actions.wolfTarget !== actions.guardianTarget && !actions.witchHealed) killed.add(actions.wolfTarget);
  if (actions.witchPoisonTarget) killed.add(actions.witchPoisonTarget);
  const players = (game.players || []).map((p: any) => killed.has(p.userId) ? { ...p, alive: false } : p);
  const dead = [...killed];
  const base = {
    ...game, players,
    lastGuardianTarget: actions.guardianTarget || null,          // a skipped night clears the "no repeat" rule
    events: [...(game.events || []), { type: "night_result", killed: dead, at: now }],
    lastResult: {
      type: "night", killed: dead, day: game.day, at: now,
      ...(settings?.revealRoles ? { revealedRoles: players.filter((p: any) => killed.has(p.userId)).map((p: any) => ({ userId: p.userId, role: p.role })) } : {})
    }
  };
  return afterDeaths(base, players, dead, "night_complete", now) || nextDay(base, now);
}

function resolveTurn(game: any, settings: any, now: number, rng: () => number) {
  const index = Number(game.turnIndex || 0);
  const role = NIGHT_ORDER[index];
  let next = runBotTurn(game, role, rng);
  if (role === "wolf") next = { ...next, nightActions: { ...next.nightActions, wolfTarget: wolfVictim(next.nightActions, rng) } };
  const following = nextTurnIndex(next, index + 1);
  if (following >= 0) return { ...next, turnIndex: following, deadline: now + turnDuration(next, following) };
  return resolveNight(next, settings, now, rng);
}

/* ---------- Hunter ---------- */
export function shootHunter(game: any, hunterId: string, targetId: string, settings: any, now: number) {
  const target = (game.players || []).find((p: any) => p.userId === targetId && isAlive(p));
  if (!target || targetId === hunterId) return null;
  const players = (game.players || []).map((p: any) =>
    p.userId === hunterId ? { ...p, hunterShot: true } : p.userId === targetId ? { ...p, alive: false } : p);
  const next = resumeAfterHunter({
    ...game,
    events: [...(game.events || []), { type: "hunter_shot", userId: hunterId, killed: [targetId], at: now }],
    lastResult: {
      ...(game.lastResult || {}), hunterId, hunterTargetId: targetId,
      ...(settings?.revealRoles ? { hunterTargetRole: target.role } : {})
    }
  }, players, now);
  return next;
}
export function applyHunterAction(game: any, userId: string, targetId: string, settings: any, now: number) {
  if (game.phase !== "hunter" || game.pendingHunterId !== userId) return { ok: false, error: "hunter_action_not_available", status: 409 };
  if (now >= Number(game.deadline || 0)) return { ok: false, error: "hunter_turn_expired", status: 409 };
  const next = shootHunter(game, userId, targetId, settings, now);
  return next ? { ok: true, game: next } : { ok: false, error: "invalid_hunter_target", status: 400 };
}
function resolveHunterTimeout(game: any, settings: any, now: number, rng: () => number) {
  const hunter = (game.players || []).find((p: any) => p.userId === game.pendingHunterId);
  if (hunter?.isBot) {
    const alive = (game.players || []).filter((p: any) => isAlive(p) && p.userId !== hunter.userId);
    const known = game.seerResults?.[hunter.userId];
    const target = alive.find((p: any) => p.userId === known?.targetUserId && known.result === "wolf") || pick(alive, rng);
    const shot = target && shootHunter(game, hunter.userId, target.userId, settings, now);
    if (shot) return shot;
  }
  return resumeAfterHunter(game, game.players || [], now);   // a human who does not shoot in time forfeits the shot
}

/* ---------- Phase machine ---------- */
export function advance(game: any, settings: any, now: number, rng: () => number = defaultRng): any {
  switch (game.phase) {
    case "hunter": return resolveHunterTimeout(game, settings, now, rng);
    case "day": return { ...game, phase: "talk", chat: [], deadline: now + discussionMs(settings) };
    case "talk": return { ...game, phase: "vote", votes: {}, revote: false, revoteCandidates: null, deadline: now + voteMs(settings) };
    case "vote": return resolveVote(game, settings, now, rng);
    case "result": return { ...game, phase: "black", deadline: now + TIMING.blackMs };
    case "black": {
      const first = nextTurnIndex(game, 0);
      const ready = { ...game, nightActions: {}, turnIndex: Math.max(first, 0) };
      return first < 0 ? resolveNight(ready, settings, now, rng) : { ...ready, phase: "turn", deadline: now + turnDuration(ready, first) };
    }
    case "turn": return resolveTurn(game, settings, now, rng);
    default: return game;
  }
}

/* True when every living human has already acted, so the phase need not wait for its timer. */
export function readyToAdvance(game: any): boolean {
  const humans = (game.players || []).filter((p: any) => isAlive(p) && !p.isBot);
  if (game.phase === "vote") return humans.every((p: any) => has(game.votes, p.userId));
  if (game.phase === "turn") {
    const role = NIGHT_ORDER[Number(game.turnIndex || 0)];
    const actors = humans.filter((p: any) => p.role === role);
    if (!actors.length) return false;
    return role === "wolf"
      ? actors.every((p: any) => has(game.nightActions?.wolfVotes, p.userId))
      : game.nightActions?.[role] !== undefined;
  }
  return false;
}

/* ---------- Leaving a running match ---------- */
export function markDeparted(game: any, userId: string, now: number) {
  const departed = (game.players || []).find((p: any) => p.userId === userId);
  if (!departed || !isAlive(departed)) return game;
  const players = game.players.map((p: any) => p.userId === userId ? { ...p, alive: false, disconnected: true } : p);
  const withEvent = { ...game, players, events: [...(game.events || []), { type: "player_left", userId, at: now }] };
  if (withEvent.phase === "hunter" && withEvent.pendingHunterId === userId) return resumeAfterHunter(withEvent, players, now);
  const winner = winnerOf(players);
  return winner ? endGame(withEvent, winner, now) : withEvent;
}

/* ---------- Persistence helpers ---------- */
/* record_lunaris_match() stores the role "guard" and the winner "village". */
export function matchRecord(game: any, roomCode: string) {
  const humans = (game.players || []).filter((p: any) => !p.isBot);
  return {
    p_room_code: roomCode,
    p_started_at: new Date(Number(game.startedAt)).toISOString(),
    p_ended_at: new Date(Number(game.endedAt || Date.now())).toISOString(),
    p_winner: game.winner === "villagers" ? "village" : "wolves",
    p_players: humans.map((p: any) => ({ id: p.userId, name: String(p.name).slice(0, 32) || "Player", role: p.role === "guardian" ? "guard" : p.role, alive: isAlive(p) })),
    eligible: humans.length >= 6 && Number.isFinite(Number(game.startedAt))
  };
}
