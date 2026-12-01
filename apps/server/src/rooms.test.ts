import { describe, expect, it } from "vitest";
import { RoomManager } from "./rooms.js";
import type { StateMessage, ChatMessage } from "@lunaris/shared";

function harness(graceMs = 60_000) {
  let t = 1_000;
  let seed = 12345;
  const timers: { id: number; at: number; fn: () => void }[] = [];
  let nextId = 1;
  const inbox = new Map<string, { event: string; payload: unknown }[]>();
  const mgr = new RoomManager({
    now: () => t,
    random: () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32),
    graceMs,
    setTimer: (fn, ms) => {
      const id = nextId++;
      timers.push({ id, at: t + ms, fn });
      return () => { const i = timers.findIndex(x => x.id === id); if (i >= 0) timers.splice(i, 1); };
    },
    emit: (u, event, payload) => { (inbox.get(u) ?? inbox.set(u, []).get(u)!).push({ event, payload }); }
  });
  const advance = (ms: number): void => {
    const target = t + ms;
    for (;;) {
      timers.sort((a, b) => a.at - b.at);
      const next = timers[0];
      if (!next || next.at > target) break;
      timers.shift(); t = Math.max(t, next.at); next.fn();
    }
    t = target;
  };
  const last = (u: string): StateMessage =>
    [...(inbox.get(u) ?? [])].reverse().find(e => e.event === "state")!.payload as StateMessage;
  const chats = (u: string): ChatMessage[] =>
    (inbox.get(u) ?? []).filter(e => e.event === "chat:msg").map(e => e.payload as ChatMessage);
  const events = (u: string) => inbox.get(u) ?? [];
  return { mgr, advance, last, chats, events, now: () => t };
}

function lobby(n: number, h = harness()) {
  const created = h.mgr.create("u1", "Host");
  if (!created.ok) throw new Error("create failed");
  const ids = ["u1"];
  for (let i = 2; i <= n; i++) { h.mgr.join(`u${i}`, `Player${i}`, created.code); ids.push(`u${i}`); }
  return { h, code: created.code, ids };
}

describe("lobby", () => {
  it("creates a room with a short code and lets players join", () => {
    const { h, code } = lobby(3);
    expect(code).toMatch(/^[A-Z]{4}-\d{3}$/);
    expect(h.last("u1").room.members).toHaveLength(3);
  });

  it("validates names, codes and double membership", () => {
    const h = harness();
    expect(h.mgr.create("a", "   ")).toEqual({ ok: false, error: "invalid_name" });
    const r = h.mgr.create("a", "Ann");
    expect(h.mgr.create("a", "Ann")).toEqual({ ok: false, error: "already_in_room" });
    expect(h.mgr.join("b", "Bob", "NOPE-000")).toEqual({ ok: false, error: "room_not_found" });
    if (r.ok) expect(h.mgr.join("b", "<b>", r.code).ok).toBe(true);
  });

  it("caps rooms at 18 and only the host can start with 6+ players", () => {
    const { h, code } = lobby(18);
    expect(h.mgr.join("u19", "Late", code)).toEqual({ ok: false, error: "room_full" });
    const small = lobby(5);
    expect(small.h.mgr.start("u1")).toEqual({ ok: false, error: "not_enough_players" });
    expect(h.mgr.start("u2")).toEqual({ ok: false, error: "not_host" });
  });

  it("sends a room invite only when the host invites an eligible player", () => {
    const { h, code } = lobby(2);
    expect(h.mgr.invite("u2", "u3")).toEqual({ ok: false, error: "not_host" });
    expect(h.mgr.invite("u1", "u1")).toEqual({ ok: false, error: "invalid_target" });
    expect(h.mgr.invite("u1", "u2")).toEqual({ ok: false, error: "already_in_room" });
    expect(h.mgr.invite("u1", "u3", false)).toEqual({ ok: false, error: "user_offline" });
    expect(h.events("u3").some(event => event.event === "room:invite:received")).toBe(false);
    expect(h.mgr.invite("u1", "u3", true)).toEqual({ ok: true });
    const invite = h.events("u3").find(event => event.event === "room:invite:received");
    expect(invite?.payload).toEqual({ roomCode: code, inviterId: "u1", inviterName: "Host" });
  });

  it("does not invite players after the room starts", () => {
    const { h, ids } = lobby(6);
    expect(h.mgr.start("u1").ok).toBe(true);
    expect(h.mgr.invite("u1", "new-player")).toEqual({ ok: false, error: "game_in_progress" });
    expect(h.events("new-player").some(event => event.event === "room:invite:received")).toBe(false);
    expect(ids).toHaveLength(6);
  });
  it("clamps host settings and reassigns host when the host leaves", () => {
    const { h } = lobby(3);
    h.mgr.setSettings("u1", { discussionSec: 9999, voteSec: 1, publicVotes: true });
    expect(h.last("u1").room.settings).toEqual({ discussionSec: 300, voteSec: 15, publicVotes: true });
    expect(h.mgr.setSettings("u2", { voteSec: 30 })).toEqual({ ok: false, error: "not_host" });
    h.mgr.leave("u1");
    expect(h.last("u2").room.hostId).toBe("u2");
  });
});

describe("game over the network layer", () => {
  it("sends each player only their own projection", () => {
    const { h, ids } = lobby(8);
    expect(h.mgr.start("u1").ok).toBe(true);
    expect(h.mgr.snapshot()[0]!.startedAt).toBe(h.now());
    for (const id of ids) {
      const view = h.last(id).view!;
      const known = view.players.filter(p => p.role !== null);
      expect(known.every(p => p.id === id || (view.me!.role === "wolf" && p.role === "wolf"))).toBe(true);
      expect(view.phase).toBe("NIGHT");
    }
  });

  it("advances phases from server timers alone and loses idle actions", () => {
    const { h } = lobby(6);
    h.mgr.start("u1");
    h.advance(20_000 * 4);                 // four night steps
    expect(h.last("u1").view!.phase).toBe("DAWN");
    h.advance(6_000 + 120_000 + 45_000);   // dawn, discussion, vote
    const v = h.last("u1").view!;
    expect(v.phase).toBe("NIGHT");
    expect(v.night).toBe(2);
    expect(v.players.every(p => p.alive)).toBe(true);
  });

  it("forces the actor to be the sender", () => {
    const { h, ids } = lobby(8);
    h.mgr.start("u1");
    const nonGuard = ids.find(id => h.last(id).view!.me!.role !== "guard")!;
    expect(h.mgr.act(nonGuard, { type: "GUARD", target: null })).toEqual({ ok: false, error: "not_allowed" });
    expect(h.mgr.act(nonGuard, { type: "GUARD", actor: "u1", target: 5 })).toEqual({ ok: false, error: "bad_request" });
  });

  it("kills a player whose reconnect grace expires, and spares one who returns", () => {
    const { h, ids } = lobby(8);
    h.mgr.start("u1");
    h.mgr.connectionChanged("u2", false);
    h.mgr.connectionChanged("u3", false);
    h.advance(30_000);
    h.mgr.connectionChanged("u3", true);
    h.advance(31_000);
    const v = h.last("u1").view!;
    expect(v.players.find(p => p.id === "u2")!.alive).toBe(false);
    expect(v.players.find(p => p.id === "u2")!.role).not.toBeNull();
    expect(v.players.find(p => p.id === "u3")!.alive).toBe(true);
    expect(ids).toHaveLength(8);
  });

  it("does not stall when a disconnected hunter's grace expires", () => {
    const { h, ids } = lobby(8);
    h.mgr.start("u1");
    const hunter = ids.find(id => h.last("u1").view!.players.find(p => p.id === id)!.role === "hunter")!;
    h.mgr.connectionChanged(hunter, false);
    h.advance(60_001);
    expect(h.last("u1").view!.phase).toBe("HUNTER_SHOT");
    expect(h.last("u1").view!.players.find(p => p.id === hunter)!.alive).toBe(false);
    h.advance(120_000);
    expect(h.last("u1").view!.phase).not.toBe("HUNTER_SHOT");
  });

  it("destroys an abandoned room", () => {
    const { h, code } = lobby(2);
    h.mgr.connectionChanged("u1", false);
    h.mgr.connectionChanged("u2", false);
    h.advance(61_000);
    expect(h.mgr.join("x", "X", code)).toEqual({ ok: false, error: "room_not_found" });
  });
});

describe("chat channels", () => {
  it("routes wolf chat to wolves only and blocks day chat at night", () => {
    const { h, ids } = lobby(8);
    h.mgr.start("u1");
    const role = (id: string) => h.last(id).view!.me!.role;
    const wolves = ids.filter(id => role(id) === "wolf");
    const other = ids.find(id => role(id) !== "wolf")!;
    expect(h.mgr.chat(other, "day", "hi")).toEqual({ ok: false, error: "chat_forbidden" });
    expect(h.mgr.chat(other, "wolves", "hi")).toEqual({ ok: false, error: "chat_forbidden" });
    expect(h.mgr.chat(wolves[0]!, "wolves", "نخطف فلان").ok).toBe(true);
    expect(h.chats(wolves[1]!)).toHaveLength(1);
    expect(h.chats(other)).toHaveLength(0);
  });

  it("lets the dead talk privately and the living talk by day", () => {
    const { h, ids } = lobby(8);
    h.mgr.start("u1");
    h.mgr.connectionChanged("u2", false);
    h.advance(61_000);                       // u2 dies
    expect(h.mgr.chat("u2", "dead", "قتلوني").ok).toBe(true);
    const living = ids.find(id => id !== "u2")!;
    expect(h.chats(living).some(c => c.channel === "dead")).toBe(false);
    h.advance(20_000 * 4 + 6_000);           // reach discussion
    expect(h.mgr.chat(living, "day", "مرحبا").ok).toBe(true);
    expect(h.chats("u2").some(c => c.channel === "day")).toBe(true);
    expect(h.mgr.chat(living, "day", "again")).toEqual({ ok: false, error: "rate_limited" });
  });
});


describe("stateless restoration", () => {
  it("restores only the requesting user as connected", () => {
    const { h, code, ids } = lobby(6);
    h.mgr.start("u1");
    const saved = h.mgr.snapshot();
    const restored = new RoomManager({
      now: h.now,
      random: () => 0.5,
      setTimer: () => () => undefined,
      emit: () => undefined
    });
    restored.restore(saved, ["u3"]);
    const members = restored.snapshot()[0]!.members;
    expect(members.find(m => m.id === "u3")!.connected).toBe(true);
    expect(members.filter(m => m.id !== "u3").every(m => !m.connected)).toBe(true);
    expect(restored.join("new-user", "New", code)).toEqual({ ok: false, error: "game_in_progress" });
    expect(ids).toHaveLength(6);
  });

  it("advances an expired phase from its stored deadline without a live timer", () => {
    let now = 10_000;
    const manager = new RoomManager({
      now: () => now,
      random: () => 0.42,
      setTimer: () => () => undefined,
      emit: () => undefined
    });
    const created = manager.create("u1", "Host");
    if (!created.ok) throw new Error("create failed");
    for (let i = 2; i <= 6; i++) manager.join(`u${i}`, `Player${i}`, created.code);
    expect(manager.start("u1").ok).toBe(true);
    expect(manager.snapshot()[0]!.game!.phase).toBe("NIGHT_GUARD");
    now += 20_001;
    expect(manager.advanceExpired()).toBe(1);
    expect(manager.snapshot()[0]!.game!.phase).toBe("NIGHT_SEER");
    expect(manager.advanceExpired()).toBe(0);
  });
});


describe("expired presence leases", () => {
  it("removes only players whose presence lease is missing", () => {
    const { h, code } = lobby(6);
    const restored = new RoomManager({
      now: h.now,
      random: () => 0.5,
      setTimer: () => () => undefined,
      emit: () => undefined,
      graceMs: 0
    });
    restored.restore(h.mgr.snapshot(), ["u1", "u3"]);
    expect(restored.expireDisconnected()).toBe(4);
    const room = restored.snapshot().find(item => item.code === code);
    expect(room?.members.map(member => member.id).sort()).toEqual(["u1", "u3"]);
  });
});
