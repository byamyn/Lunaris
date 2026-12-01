import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { commitRoomSnapshot, type PersistedRoom } from "./persistence.js";

const room: PersistedRoom = {
  code: "TEST-123",
  hostId: "host-user",
  status: "LOBBY",
  members: [{ id: "host-user", name: "Host", connected: true, left: false }],
  settings: { discussionSec: 120, voteSec: 45, publicVotes: false },
  game: null,
  startedAt: null,
  chat: []
};

describe("commitRoomSnapshot", () => {
  it("sends a versioned commit to the privileged RPC", async () => {
    const rpc = vi.fn().mockResolvedValue({
      data: [{ committed: true, version: 8 }],
      error: null
    });
    const client = { rpc } as unknown as SupabaseClient;

    await expect(commitRoomSnapshot(client, room, 7, "room_updated", { status: "LOBBY" }))
      .resolves.toEqual({ version: 8 });
    expect(rpc).toHaveBeenCalledWith("commit_room_snapshot", {
      p_code: "TEST-123",
      p_owner_id: "host-user",
      p_expected_version: 7,
      p_payload: room,
      p_event_type: "room_updated",
      p_public_payload: { status: "LOBBY" }
    });
  });

  it("returns null when another worker won the compare-and-swap", async () => {
    const rpc = vi.fn().mockResolvedValue({
      data: [{ committed: false, version: null }],
      error: null
    });
    const client = { rpc } as unknown as SupabaseClient;
    await expect(commitRoomSnapshot(client, room, 7)).resolves.toBeNull();
  });

  it("rejects invalid expected versions before calling the database", async () => {
    const rpc = vi.fn();
    const client = { rpc } as unknown as SupabaseClient;
    await expect(commitRoomSnapshot(client, room, -1)).rejects.toThrow("Invalid expected room snapshot version.");
    expect(rpc).not.toHaveBeenCalled();
  });

  it("surfaces database errors", async () => {
    const rpc = vi.fn().mockResolvedValue({
      data: null,
      error: { message: "permission denied" }
    });
    const client = { rpc } as unknown as SupabaseClient;
    await expect(commitRoomSnapshot(client, room, 0)).rejects.toThrow("permission denied");
  });
});
