import type { SupabaseClient } from "@supabase/supabase-js";
import type { PersistedRoom } from "./rooms.js";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** Load snapshots only from the private server-side table. */
export async function loadRoomSnapshots(client: SupabaseClient): Promise<PersistedRoom[]> {
  const { data, error } = await client.from("room_snapshots").select("payload");
  if (error) throw new Error(`Could not load Lunaris room snapshots: ${error.message}`);
  return (data ?? []).map(row => row.payload as unknown as PersistedRoom);
}

/** Persist authenticated UUID-backed rooms; local guest rooms intentionally remain ephemeral. */
export async function saveRoomSnapshots(client: SupabaseClient, rooms: PersistedRoom[]): Promise<void> {
  const rows = rooms
    .filter(room => UUID.test(room.hostId) && room.members.every(member => UUID.test(member.id)))
    .map(room => ({ code: room.code, owner_id: room.hostId, payload: room, updated_at: new Date().toISOString() }));
  if (rows.length > 0) {
    const { error } = await client.from("room_snapshots").upsert(rows, { onConflict: "code" });
    if (error) throw new Error(`Could not persist Lunaris rooms: ${error.message}`);
  }
  // Remove abandoned snapshots after 24 hours; active rooms are refreshed on every state change.
  const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const { error: cleanupError } = await client.from("room_snapshots").delete().lt("updated_at", cutoff);
  if (cleanupError) throw new Error(`Could not clean expired Lunaris snapshots: ${cleanupError.message}`);
}

export async function deleteRoomSnapshot(client: SupabaseClient, code: string): Promise<void> {
  const { error } = await client.from("room_snapshots").delete().eq("code", code);
  if (error) throw new Error(`Could not delete Lunaris room snapshot: ${error.message}`);
}
