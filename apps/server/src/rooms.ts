import {
  applyAction, createGame, viewFor,
  type Action, type GameState
} from "@lunaris/game-engine";
import type {
  Ack, ChatChannel, ChatMessage, ClientAction, MemberInfo, RoomInfo, RoomSettings, StateMessage
} from "@lunaris/shared";

export interface PersistedRoom {
  code: string;
  hostId: string;
  status: "LOBBY" | "PLAYING" | "FINISHED";
  members: { id: string; name: string; connected: boolean; left: boolean }[];
  settings: RoomSettings;
  game: GameState | null;
  startedAt: number | null;
  chat: ChatMessage[];
}

export interface Deps {
  now(): number;
  /** Schedules fn after ms and returns a cancel function. */
  setTimer(fn: () => void, ms: number): () => void;
  /** Delivers an event to every live socket of a user. */
  emit(userId: string, event: string, payload: unknown): void;
  random(): number;
  /** Reconnect grace period (default 60 s, per the approved rules). */
  graceMs?: number;
  persist?(rooms: PersistedRoom[]): Promise<void>;
  deleteSnapshot?(code: string): Promise<void>;
}

interface Member {
  id: string; name: string; connected: boolean; left: boolean;
  cancelGrace: (() => void) | null; lastChatAt: number;
}

interface Room {
  code: string; hostId: string; status: "LOBBY" | "PLAYING" | "FINISHED";
  members: Member[]; settings: RoomSettings; game: GameState | null; startedAt: number | null;
  cancelTimer: (() => void) | null; chat: ChatMessage[];
}

export const MIN_PLAYERS = 6;
export const MAX_PLAYERS = 18;
export const DEFAULT_ROOM_SETTINGS: RoomSettings = { discussionSec: 120, voteSec: 45, publicVotes: false };
const CHAT_MAX = 300, CHAT_HISTORY = 100, CHAT_GAP_MS = 400;
const CODE_LETTERS = "ABCDEFGHJKMNPQRSTUVWXYZ";

const fail = (error: string): { ok: false; error: string } => ({ ok: false, error });
const clampInt = (v: unknown, min: number, max: number): number | null =>
  typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : null;

export function cleanName(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const n = raw.replace(/[\u0000-\u001f\u007f<>]/g, "").replace(/\s+/g, " ").trim().slice(0, 20);
  return n.length > 0 ? n : null;
}

export class RoomManager {
  private rooms = new Map<string, Room>();
  private byUser = new Map<string, string>();
  private persistenceQueue: Promise<void> = Promise.resolve();
  private persistenceError: unknown = null;
  constructor(private readonly deps: Deps) {}

  snapshot(): PersistedRoom[] {
    return [...this.rooms.values()].map(room => ({
      code: room.code, hostId: room.hostId, status: room.status,
      members: room.members.map(({ id, name, connected, left }) => ({ id, name, connected, left })),
      settings: { ...room.settings }, game: room.game, startedAt: room.startedAt, chat: room.chat
    }));
  }

  restore(snapshots: PersistedRoom[], connectedUserIds: readonly string[] = []): void {
    const connected = new Set(connectedUserIds);
    for (const saved of snapshots) {
      if (!saved || !/^[A-Z0-9]{4}-[A-Z0-9]{3}$/.test(saved.code) ||
          !Array.isArray(saved.members) || this.rooms.has(saved.code)) continue;
      const members: Member[] = saved.members.map(m => ({
        id: m.id, name: m.name, connected: connected.has(m.id), left: m.left,
        cancelGrace: null, lastChatAt: -Infinity
      }));
      const room: Room = {
        code: saved.code, hostId: saved.hostId, status: saved.status,
        members, settings: saved.settings, game: saved.game, startedAt: saved.startedAt ?? null,
        cancelTimer: null, chat: Array.isArray(saved.chat) ? saved.chat.slice(-CHAT_HISTORY) : []
      };
      this.rooms.set(room.code, room);
      for (const member of members) {
        if (!member.left) {
          this.byUser.set(member.id, room.code);
          if (!member.connected) {
            member.cancelGrace = this.deps.setTimer(() => this.graceExpired(room, member.id), this.deps.graceMs ?? 60_000);
          }
        }
      }
      if (room.status === "PLAYING") this.schedule(room);
    }
  }

  async flushPersistence(): Promise<void> {
    await this.persistenceQueue;
    if (this.persistenceError) throw this.persistenceError;
  }

  private persist(): void {
    if (!this.deps.persist) return;
    const snapshots = this.snapshot();
    this.persistenceQueue = this.persistenceQueue
      .then(async () => {
        await this.deps.persist!(snapshots);
        this.persistenceError = null;
      })
      .catch(error => {
        this.persistenceError = error;
        console.error("Lunaris persistence failed", error);
      });
  }

  /* ───── lobby ───── */

  create(userId: string, rawName: unknown): Ack<{ code: string }> {
    const name = cleanName(rawName);
    if (!name) return fail("invalid_name");
    if (this.byUser.has(userId)) return fail("already_in_room");
    const code = this.newCode();
    const room: Room = {
      code, hostId: userId, status: "LOBBY", settings: { ...DEFAULT_ROOM_SETTINGS },
      members: [this.member(userId, name)], game: null, startedAt: null, cancelTimer: null, chat: []
    };
    this.rooms.set(code, room);
    this.byUser.set(userId, code);
    this.broadcast(room);
    return { ok: true, code };
  }

  join(userId: string, rawName: unknown, rawCode: unknown): Ack<{ code: string }> {
    const code = typeof rawCode === "string" ? rawCode.trim().toUpperCase() : "";
    const room = this.rooms.get(code);
    if (!room) return fail("room_not_found");
    const existing = room.members.find(m => m.id === userId && !m.left);
    if (existing) { this.connectionChanged(userId, true); return { ok: true, code }; }
    const name = cleanName(rawName);
    if (!name) return fail("invalid_name");
    if (this.byUser.has(userId)) return fail("already_in_room");
    if (room.status === "PLAYING") return fail("game_in_progress");
    if (room.members.filter(m => !m.left).length >= MAX_PLAYERS) return fail("room_full");
    room.members.push(this.member(userId, name));
    this.byUser.set(userId, code);
    this.broadcast(room);
    return { ok: true, code };
  }

  invite(userId: string, targetId: string, targetOnline = true): Ack {
    if (!targetId || targetId === userId) return fail("invalid_target");
    if (!targetOnline) return fail("user_offline");
    const room = this.roomOf(userId);
    if (!room) return fail("not_in_room");
    if (room.hostId !== userId) return fail("not_host");
    if (room.status !== "LOBBY") return fail("game_in_progress");
    if (room.members.some(member => member.id === targetId && !member.left)) return fail("already_in_room");
    if (this.byUser.has(targetId)) return fail("already_in_room");
    if (room.members.filter(member => !member.left).length >= MAX_PLAYERS) return fail("room_full");
    const inviter = room.members.find(member => member.id === userId);
    if (!inviter) return fail("not_in_room");
    this.deps.emit(targetId, "room:invite:received", {
      roomCode: room.code, inviterId: userId, inviterName: inviter.name
    });
    return { ok: true };
  }

  leave(userId: string): Ack {
    const room = this.roomOf(userId);
    if (!room) return fail("not_in_room");
    const m = room.members.find(x => x.id === userId)!;
    if (room.status === "PLAYING" && room.game) {
      const r = applyAction(room.game, { type: "LEAVE", actor: userId }, this.deps.now());
      if (r.ok) room.game = r.state;
      m.left = true;
    } else if (room.status === "LOBBY") {
      room.members = room.members.filter(x => x.id !== userId);
    } else m.left = true;
    m.cancelGrace?.();
    this.byUser.delete(userId);
    this.deps.emit(userId, "state", { serverNow: this.deps.now(), room: null, view: null });
    this.afterLeave(room);
    return { ok: true };
  }

  setSettings(userId: string, input: unknown): Ack {
    const room = this.roomOf(userId);
    if (!room) return fail("not_in_room");
    if (room.hostId !== userId) return fail("not_host");
    if (room.status === "PLAYING") return fail("game_in_progress");
    const i = (input ?? {}) as Record<string, unknown>;
    const d = clampInt(i.discussionSec, 30, 300), v = clampInt(i.voteSec, 15, 120);
    if (d !== null) room.settings.discussionSec = d;
    if (v !== null) room.settings.voteSec = v;
    if (typeof i.publicVotes === "boolean") room.settings.publicVotes = i.publicVotes;
    this.broadcast(room);
    return { ok: true };
  }

  start(userId: string): Ack {
    const room = this.roomOf(userId);
    if (!room) return fail("not_in_room");
    if (room.hostId !== userId) return fail("not_host");
    if (room.status === "PLAYING") return fail("game_in_progress");
    const members = room.members.filter(m => !m.left && (m.connected || m.id === userId));
    if (members.length < MIN_PLAYERS) return fail("not_enough_players");
    if (members.length > MAX_PLAYERS) return fail("room_full");
    room.members = members;
    room.startedAt = this.deps.now();
    room.game = createGame({
      players: members.map(m => ({ id: m.id, name: m.name })),
      now: this.deps.now(), rng: () => this.deps.random(),
      settings: {
        discussionMs: room.settings.discussionSec * 1000,
        voteMs: room.settings.voteSec * 1000,
        publicVotes: room.settings.publicVotes
      }
    });
    room.status = "PLAYING";
    room.chat = [];
    this.schedule(room);
    this.broadcast(room);
    return { ok: true };
  }

  /** Resolve members whose durable presence lease has expired. */
  expireDisconnected(): number {
    let expired = 0;
    for (const room of [...this.rooms.values()]) {
      for (const member of [...room.members]) {
        if (this.rooms.get(room.code) !== room) break;
        if (member.left || member.connected) continue;
        this.graceExpired(room, member.id);
        expired += 1;
      }
    }
    return expired;
  }

  /** Send a fresh private projection and permitted chat history to one player. */
  syncUser(userId: string): void {
    const room = this.roomOf(userId);
    if (!room) return;
    const message: StateMessage = {
      serverNow: this.deps.now(),
      room: this.info(room),
      view: room.game ? viewFor(room.game, userId) : null
    };
    this.deps.emit(userId, "state", message);
    this.deps.emit(userId, "chat:history", room.chat.filter(item => this.canRead(room, userId, item.channel)));
  }

  /**
   * Advance at most one overdue phase per room. Serverless request handlers call
   * this after restoring snapshots; correctness depends on persisted deadlines,
   * never on a function instance keeping a setTimeout alive.
   */
  advanceExpired(now = this.deps.now()): number {
    let advanced = 0;
    for (const room of this.rooms.values()) {
      if (room.status !== "PLAYING" || !room.game || room.game.deadline === null || now < room.game.deadline) continue;
      const result = applyAction(room.game, { type: "TIMEOUT" }, now);
      if (result.ok) {
        room.game = result.state;
        this.afterChange(room);
        advanced += 1;
      }
    }
    return advanced;
  }

  /* ───── gameplay ───── */

  act(userId: string, raw: unknown): Ack {
    const room = this.roomOf(userId);
    if (!room || room.status !== "PLAYING" || !room.game) return fail("no_game");
    const action = this.toAction(userId, raw);
    if (!action) return fail("bad_request");
    return this.apply(room, action);
  }

  private toAction(actor: string, raw: unknown): Action | null {
    if (typeof raw !== "object" || raw === null) return null;
    const a = raw as Record<string, unknown>;
    const target = a.target;
    const tStr = typeof target === "string";
    const tNullable = tStr || target === null;
    switch (a.type) {
      case "GUARD": case "SEER": case "VOTE":
        return tNullable ? { type: a.type, actor, target: target as string | null } : null;
      case "WOLF_VOTE": case "HUNTER_SHOOT":
        return tStr ? { type: a.type, actor, target } : null;
      case "WITCH":
        return typeof a.save === "boolean" && (typeof a.poison === "string" || a.poison === null)
          ? { type: "WITCH", actor, save: a.save, poison: a.poison as string | null } : null;
      default: return null;
    }
  }

  private apply(room: Room, action: Action): Ack {
    if (!room.game) return fail("no_game");
    const r = applyAction(room.game, action, this.deps.now());
    if (r.ok === false) return fail(r.error);
    room.game = r.state;
    this.afterChange(room);
    return { ok: true };
  }

  private afterChange(room: Room): void {
    if (room.game?.phase === "GAME_OVER") {
      room.cancelTimer?.(); room.cancelTimer = null;
      room.status = "FINISHED";
    } else this.schedule(room);
    this.broadcast(room);
  }

  private schedule(room: Room): void {
    room.cancelTimer?.(); room.cancelTimer = null;
    const deadline = room.game?.deadline;
    if (deadline == null) return;
    room.cancelTimer = this.deps.setTimer(() => this.fire(room), Math.max(0, deadline - this.deps.now()));
  }

  private fire(room: Room): void {
    room.cancelTimer = null;
    if (!room.game || room.status !== "PLAYING") return;
    const r = applyAction(room.game, { type: "TIMEOUT" }, this.deps.now());
    if (r.ok === true) { room.game = r.state; this.afterChange(room); }
    else if (r.ok === false && r.error === "too_early") this.schedule(room);
  }

  /* ───── chat ───── */

  chat(userId: string, channel: unknown, rawText: unknown): Ack {
    const room = this.roomOf(userId);
    if (!room) return fail("not_in_room");
    if (channel !== "day" && channel !== "wolves" && channel !== "dead") return fail("bad_request");
    if (typeof rawText !== "string") return fail("bad_request");
    const text = rawText.replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, CHAT_MAX);
    if (!text) return fail("empty");
    const m = room.members.find(x => x.id === userId)!;
    const now = this.deps.now();
    if (now - m.lastChatAt < CHAT_GAP_MS) return fail("rate_limited");
    if (!this.canWrite(room, userId, channel)) return fail("chat_forbidden");
    m.lastChatAt = now;
    const msg: ChatMessage = { channel, from: { id: userId, name: m.name }, text, at: now };
    room.chat.push(msg);
    if (room.chat.length > CHAT_HISTORY) room.chat.shift();
    for (const r of room.members) {
      if (!r.left && this.canRead(room, r.id, channel)) this.deps.emit(r.id, "chat:msg", msg);
    }
    this.persist();
    return { ok: true };
  }

  private canRead(room: Room, userId: string, ch: ChatChannel): boolean {
    if (ch === "day") return true;
    const p = room.game?.players.find(x => x.id === userId);
    if (!p || room.status !== "PLAYING") return false;
    return ch === "wolves" ? p.role === "wolf" : !p.alive;
  }

  private canWrite(room: Room, userId: string, ch: ChatChannel): boolean {
    if (room.status !== "PLAYING" || !room.game) return ch === "day";
    const p = room.game.players.find(x => x.id === userId);
    if (!p) return false;
    const phase = room.game.phase;
    if (ch === "dead") return !p.alive;
    if (ch === "wolves") return p.alive && p.role === "wolf" && phase.startsWith("NIGHT_");
    return p.alive && (phase === "DAWN" || phase === "DISCUSSION" || phase === "VOTE" || phase === "REVOTE");
  }

  /* ───── connectivity ───── */

  connectionChanged(userId: string, connected: boolean): void {
    const room = this.roomOf(userId);
    if (!room) return;
    const m = room.members.find(x => x.id === userId)!;
    const wasConnected = m.connected;
    m.cancelGrace?.(); m.cancelGrace = null;
    m.connected = connected;
    if (connected) {
      this.broadcast(room, !wasConnected);
      this.deps.emit(userId, "chat:history", room.chat.filter(c => this.canRead(room, userId, c.channel)));
      return;
    }
    m.cancelGrace = this.deps.setTimer(() => this.graceExpired(room, userId), this.deps.graceMs ?? 60_000);
    this.broadcast(room);
  }

  private graceExpired(room: Room, userId: string): void {
    const m = room.members.find(x => x.id === userId);
    if (!m || m.connected || m.left) return;
    m.cancelGrace = null;
    if (room.status === "LOBBY") {
      room.members = room.members.filter(x => x.id !== userId);
      this.byUser.delete(userId);
    } else if (room.status === "PLAYING" && room.game) {
      const r = applyAction(room.game, { type: "LEAVE", actor: userId }, this.deps.now());
      if (r.ok) { room.game = r.state; this.afterChange(room); }
    }
    this.afterLeave(room);
  }

  /* ───── internals ───── */

  private afterLeave(room: Room): void {
    const active = room.members.filter(m => !m.left && (m.connected || m.cancelGrace));
    if (active.length === 0) { this.destroy(room); return; }
    if (!room.members.some(m => m.id === room.hostId && !m.left)) {
      room.hostId = (active.find(m => m.connected) ?? active[0]!).id;
    }
    if (room.status === "PLAYING") this.afterChange(room); else this.broadcast(room);
  }

  private destroy(room: Room): void {
    room.cancelTimer?.();
    for (const m of room.members) { m.cancelGrace?.(); if (this.byUser.get(m.id) === room.code) this.byUser.delete(m.id); }
    this.rooms.delete(room.code);
    if (this.deps.deleteSnapshot) {
      this.persistenceQueue = this.persistenceQueue
        .then(() => this.deps.deleteSnapshot!(room.code))
        .catch(error => { console.error("Lunaris snapshot deletion failed", error); });
    }
  }

  private member(id: string, name: string): Member {
    return { id, name, connected: true, left: false, cancelGrace: null, lastChatAt: -Infinity };
  }

  private roomOf(userId: string): Room | undefined {
    const code = this.byUser.get(userId);
    return code ? this.rooms.get(code) : undefined;
  }

  private newCode(): string {
    for (;;) {
      let s = "";
      for (let i = 0; i < 4; i++) s += CODE_LETTERS[Math.floor(this.deps.random() * CODE_LETTERS.length)];
      const code = `${s}-${String(Math.floor(this.deps.random() * 900) + 100)}`;
      if (!this.rooms.has(code)) return code;
    }
  }

  private info(room: Room): RoomInfo {
    const members: MemberInfo[] = room.members.filter(m => !m.left)
      .map(m => ({ id: m.id, name: m.name, connected: m.connected, isHost: m.id === room.hostId }));
    return {
      code: room.code, hostId: room.hostId, status: room.status, members,
      settings: { ...room.settings }, minPlayers: MIN_PLAYERS, maxPlayers: MAX_PLAYERS
    };
  }

  private broadcast(room: Room, persist = true): void {
    const info = this.info(room), serverNow = this.deps.now();
    for (const m of room.members) {
      if (m.left) continue;
      const msg: StateMessage = { serverNow, room: info, view: room.game ? viewFor(room.game, m.id) : null };
      this.deps.emit(m.id, "state", msg);
    }
    if (persist) this.persist();
  }
}
