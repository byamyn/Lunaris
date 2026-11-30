import { describe, expect, it } from "vitest";
import { RoomManager } from "./rooms.js";

function manager() {
  const inbox: { user: string; event: string; payload: any }[] = [];
  const mgr = new RoomManager({
    now: () => 10_000,
    random: Math.random,
    setTimer: () => () => undefined,
    emit: (user, event, payload) => inbox.push({ user, event, payload })
  });
  return { mgr, inbox };
}

describe("room snapshot recovery", () => {
  it("restores a live game and reconnects its players", () => {
    const first = manager();
    const created = first.mgr.create("u1", "Host");
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    for (let i = 2; i <= 6; i++) {
      expect(first.mgr.join(`u${i}`, `Player ${i}`, created.code).ok).toBe(true);
    }
    expect(first.mgr.start("u1").ok).toBe(true);

    const second = manager();
    second.mgr.restore(first.mgr.snapshot());
    for (let i = 1; i <= 6; i++) second.mgr.connectionChanged(`u${i}`, true);

    const hostState = second.inbox
      .filter(item => item.user === "u1" && item.event === "state")
      .at(-1)?.payload;

    expect(hostState.room.code).toBe(created.code);
    expect(hostState.room.members).toHaveLength(6);
    expect(hostState.view.phase).toBe("NIGHT");
    expect(hostState.view.me.role).toBeTruthy();
  });
});
