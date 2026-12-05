// Minimal in-memory stand-in for @supabase/supabase-js, just enough to run the Edge Function in tests.
export const db = { room_snapshots: [], room_presence: [], rpcCalls: [], reset() { this.room_snapshots = []; this.room_presence = []; this.rpcCalls = []; } };
const pathValue = (row, path) => { const [col, key] = path.split("->>"); return key ? row[col]?.[key] : row[col]; };

class Query {
  constructor(table) { this.table = table; this.filters = []; this.mode = "select"; }
  select() { return this; }
  eq(key, value) { this.filters.push((r) => r[key] === value); return this; }
  filter(path, _op, value) { this.filters.push((r) => String(pathValue(r, path)) === value); return this; }
  order() { return this; }
  limit(n) { this.max = n; return this; }
  upsert(values, options) { this.mode = "upsert"; this.values = values; this.conflict = options?.onConflict; return this; }
  update(values) { this.mode = "update"; this.values = values; return this; }
  delete() { this.mode = "delete"; return this; }
  async run() {
    const rows = db[this.table];
    const matches = rows.filter((r) => this.filters.every((f) => f(r)));
    if (this.mode === "upsert") {
      const existing = rows.find((r) => r[this.conflict] === this.values[this.conflict]);
      if (existing) Object.assign(existing, this.values); else rows.push({ ...this.values });
      return { data: null, error: null };
    }
    if (this.mode === "update") { matches.forEach((r) => Object.assign(r, this.values)); return { data: null, error: null }; }
    if (this.mode === "delete") { db[this.table] = rows.filter((r) => !matches.includes(r)); return { data: null, error: null }; }
    return { data: structuredClone(matches.slice(0, this.max ?? matches.length)), error: null };
  }
  async maybeSingle() { const r = await this.run(); return { data: r.data[0] ?? null, error: null }; }
  async single() { const r = await this.run(); return r.data[0] ? { data: r.data[0], error: null } : { data: null, error: { message: "not found" } }; }
  then(resolve, reject) { return this.run().then(resolve, reject); }
}

export function createClient(_url, key, options) {
  const header = options?.global?.headers?.Authorization || "";
  return {
    auth: {
      async getUser() {
        const id = header.replace(/^Bearer\s+tok-/, "");
        return id && header.includes("tok-") ? { data: { user: { id, is_anonymous: false } }, error: null } : { data: { user: null }, error: { message: "bad token" } };
      }
    },
    from: (table) => new Query(table),
    channel: () => ({ send: async () => "ok" }),
    removeChannel: async () => {},
    async rpc(name, args) {
      db.rpcCalls.push({ name, args });
      if (name === "consume_room_command_limit") return { data: true, error: null };
      if (name === "record_lunaris_match") return { data: [{ inserted: true }], error: null };
      if (name === "commit_room_snapshot") {
        const row = db.room_snapshots.find((r) => r.code === args.p_code);
        if (row && Number(row.version) !== Number(args.p_expected_version)) return { data: [{ committed: false }], error: null };
        const next = { code: args.p_code, owner_id: args.p_owner_id, payload: structuredClone(args.p_payload), version: (row ? Number(row.version) : 0) + 1, room_status: args.p_payload.status, updated_at: new Date().toISOString() };
        if (row) Object.assign(row, next); else db.room_snapshots.push(next);
        return { data: [{ committed: true }], error: null };
      }
      return { data: null, error: { message: "unknown rpc " + name } };
    }
  };
}
