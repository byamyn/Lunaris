import type { SupabaseClient } from "@supabase/supabase-js";
import type { PersistedRoom } from "./rooms.js";

/** Load snapshots only from the private server-side table. */
export async function loadRoomSnapshots(client: SupabaseClient): Promise<PersistedRoom[]> {
  const { data, error } = await client.from("room_snapshots").select("payload");
  if (error) throw new Error(`Could not load Lunaris room snapshots: ${error.message}`);
  return (data ?? []).map(row => row.payload as unknown as PersistedRoom);
}

/** Persist room state for authenticated users and server-issued guest identities. */
export async function saveRoomSnapshots(client: SupabaseClient, rooms: PersistedRoom[]): Promise<void> {
  const rows = rooms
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
