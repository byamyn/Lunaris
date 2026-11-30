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

/**
 * Atomically commit one room revision. A null result means another worker has
 * already advanced the room; callers must reload instead of broadcasting stale state.
 * This must only be called with the server-side service-role client.
 */
export async function commitRoomSnapshot(
  client: SupabaseClient,
  room: PersistedRoom,
  expectedVersion: number,
  eventType = "state_changed",
  publicPayload: Record<string, unknown> = {}
): Promise<{ version: number } | null> {
  if (!Number.isSafeInteger(expectedVersion) || expectedVersion < 0) {
    throw new Error("Invalid expected room snapshot version.");
  }
  const { data, error } = await client.rpc("commit_room_snapshot", {
    p_code: room.code,
    p_owner_id: room.hostId,
    p_expected_version: expectedVersion,
    p_payload: room,
    p_event_type: eventType,
    p_public_payload: publicPayload
  });
  if (error) throw new Error(`Could not commit Lunaris room revision: ${error.message}`);
  const row = Array.isArray(data) ? data[0] : data;
  if (!row || row.committed !== true) return null;
  const version = Number(row.version);
  if (!Number.isSafeInteger(version) || version !== expectedVersion + 1) {
    throw new Error("Supabase returned an invalid room snapshot version.");
  }
  return { version };
}

export interface VersionedRoomSnapshot {
  room: PersistedRoom;
  version: number;
}

/** Load authoritative room payloads together with their CAS revision. */
export async function loadVersionedRoomSnapshots(client: SupabaseClient): Promise<VersionedRoomSnapshot[]> {
  const { data, error } = await client.from("room_snapshots").select("payload,version");
  if (error) throw new Error(`Could not load versioned Lunaris snapshots: ${error.message}`);
  return (data ?? []).map(row => ({
    room: row.payload as unknown as PersistedRoom,
    version: Number(row.version)
  }));
}
