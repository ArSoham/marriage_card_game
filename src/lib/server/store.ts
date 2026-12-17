import postgres from "postgres";
import type { RoomState } from "../game/types";

export interface PlayerRow {
  id: string;
  nickname: string;
  avatar: string;
}

export interface Reaction {
  id: number;
  playerId: string;
  kind: string;
  at: number;
  target?: string | null;
}

export interface Store {
  findPlayer(tokenHash: string): Promise<PlayerRow | null>;
  savePlayer(p: PlayerRow, tokenHash: string): Promise<void>;
  createRoom(state: RoomState): Promise<boolean>;
  readRoom(code: string): Promise<{ state: RoomState; version: number } | null>;
  // Runs `fn` while holding the room's lock; a returned state is written with version + 1.
  withRoom<T>(
    code: string,
    fn: (state: RoomState, version: number) => Promise<{ state?: RoomState; out: T }> | { state?: RoomState; out: T },
  ): Promise<{ out: T; version: number; changed: boolean }>;
  touch(code: string, playerId: string): Promise<void>;
  onlineSince(code: string, seconds: number): Promise<Set<string>>;
  addReaction(code: string, playerId: string, kind: string, cooldownMs: number, target?: string | null): Promise<Reaction | null>;
  recentReactions(code: string, ms: number): Promise<Reaction[]>;
}

export class NotFound extends Error {}

// ---------- Postgres (Supabase) ----------

const SCHEMA = `
create schema if not exists vandol;
create table if not exists vandol.players (
  id uuid primary key,
  token_hash text unique not null,
  nickname text not null,
  avatar text not null,
  created_at timestamptz not null default now()
);
create table if not exists vandol.rooms (
  code text primary key,
  state jsonb not null,
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists vandol.presence (
  room_code text not null,
  player_id uuid not null,
  last_seen timestamptz not null default now(),
  last_reaction timestamptz,
  primary key (room_code, player_id)
);
create table if not exists vandol.reactions (
  id bigserial primary key,
  room_code text not null,
  player_id uuid not null,
  kind text not null,
  target uuid,
  created_at timestamptz not null default now()
);
create index if not exists reactions_room_time on vandol.reactions (room_code, created_at);
alter table vandol.players enable row level security;
alter table vandol.rooms enable row level security;
alter table vandol.presence enable row level security;
alter table vandol.reactions enable row level security;
`;

function pgStore(url: string): Store {
  const local = /localhost|127\.0\.0\.1/.test(url);
  // Small, short-lived pool: the Supabase session pooler allows only 15 clients across all server instances.
  const sql = postgres(url, { prepare: false, max: 2, idle_timeout: 2, max_lifetime: 60, connect_timeout: 10, ssl: local ? false : "require" });
  let ready: Promise<unknown> | null = null;
  // DDL locks whole tables, so only run it when the tables are missing (a lock-free check).
  const setup = async () => {
    const [r] = await sql`select to_regclass('vandol.reactions') is not null as ok,
      exists (select 1 from information_schema.columns where table_schema = 'vandol' and table_name = 'reactions' and column_name = 'target') as target`;
    if (!r.ok) await sql.begin(async (tx) => (await tx`set local lock_timeout = '5s'`, tx.unsafe(SCHEMA)));
    else if (!r.target) await sql.begin(async (tx) => (await tx`set local lock_timeout = '5s'`, tx`alter table vandol.reactions add column if not exists target uuid`));
  };
  const init = () => (ready ??= setup().catch((e) => ((ready = null), Promise.reject(e))));
  const q = async () => (await init(), sql);

  return {
    async findPlayer(hash) {
      const db = await q();
      const [r] = await db`select id, nickname, avatar from vandol.players where token_hash = ${hash}`;
      return r ? { id: r.id, nickname: r.nickname, avatar: r.avatar } : null;
    },
    async savePlayer(p, hash) {
      const db = await q();
      await db`insert into vandol.players (id, token_hash, nickname, avatar) values (${p.id}, ${hash}, ${p.nickname}, ${p.avatar})
        on conflict (id) do update set nickname = excluded.nickname, avatar = excluded.avatar`;
    },
    async createRoom(state) {
      const db = await q();
      const r = await db`insert into vandol.rooms (code, state) values (${state.code}, ${db.json(state as never)})
        on conflict do nothing returning code`;
      return r.length === 1;
    },
    async readRoom(code) {
      const db = await q();
      const [r] = await db`select state, version from vandol.rooms where code = ${code}`;
      return r ? { state: r.state as RoomState, version: r.version } : null;
    },
    async withRoom(code, fn) {
      const db = await q();
      return db.begin(async (tx) => {
        await tx`set local lock_timeout = '5s'`;
        const [r] = await tx`select state, version from vandol.rooms where code = ${code} for update`;
        if (!r) throw new NotFound("Room not found");
        const { state, out } = await fn(r.state as RoomState, r.version);
        if (!state) return { out, version: r.version as number, changed: false };
        const [u] = await tx`update vandol.rooms set state = ${tx.json(state as never)}, version = version + 1, updated_at = now()
          where code = ${code} returning version`;
        return { out, version: u.version as number, changed: true };
      }) as never;
    },
    async touch(code, playerId) {
      const db = await q();
      await db`insert into vandol.presence (room_code, player_id) values (${code}, ${playerId})
        on conflict (room_code, player_id) do update set last_seen = now()`;
    },
    async onlineSince(code, seconds) {
      const db = await q();
      const rows = await db`select player_id from vandol.presence
        where room_code = ${code} and last_seen > now() - make_interval(secs => ${seconds})`;
      return new Set(rows.map((r) => r.player_id as string));
    },
    async addReaction(code, playerId, kind, cooldownMs, target) {
      const db = await q();
      const ok = await db`update vandol.presence set last_reaction = now()
        where room_code = ${code} and player_id = ${playerId}
          and (last_reaction is null or last_reaction < now() - make_interval(secs => ${cooldownMs / 1000}))
        returning player_id`;
      if (!ok.length) return null;
      const [r] = await db`insert into vandol.reactions (room_code, player_id, kind, target) values (${code}, ${playerId}, ${kind}, ${target ?? null})
        returning id, extract(epoch from created_at) * 1000 as at`;
      if (Math.random() < 0.05) await db`delete from vandol.reactions where created_at < now() - interval '1 hour'`;
      return { id: Number(r.id), playerId, kind, at: Number(r.at), target: target ?? null };
    },
    async recentReactions(code, ms) {
      const db = await q();
      const rows = await db`select id, player_id, kind, target, extract(epoch from created_at) * 1000 as at from vandol.reactions
        where room_code = ${code} and created_at > now() - make_interval(secs => ${ms / 1000}) order by id`;
      return rows.map((r) => ({ id: Number(r.id), playerId: r.player_id, kind: r.kind, at: Number(r.at), target: r.target ?? null }));
    },
  };
}

// ---------- In-memory (local play without a database) ----------

interface Mem {
  players: Map<string, PlayerRow & { hash: string }>;
  rooms: Map<string, { state: RoomState; version: number }>;
  locks: Map<string, Promise<unknown>>;
  seen: Map<string, number>;
  lastReaction: Map<string, number>;
  reactions: Map<string, Reaction[]>;
  nextId: number;
}

function memStore(): Store {
  const g = globalThis as unknown as { __vandolMem?: Mem };
  const m = (g.__vandolMem ??= {
    players: new Map(),
    rooms: new Map(),
    locks: new Map(),
    seen: new Map(),
    lastReaction: new Map(),
    reactions: new Map(),
    nextId: 1,
  } as Mem);
  return {
    async findPlayer(hash) {
      for (const p of m.players.values()) if (p.hash === hash) return { id: p.id, nickname: p.nickname, avatar: p.avatar };
      return null;
    },
    async savePlayer(p, hash) {
      m.players.set(p.id, { ...p, hash });
    },
    async createRoom(state) {
      if (m.rooms.has(state.code)) return false;
      m.rooms.set(state.code, { state: structuredClone(state), version: 1 });
      return true;
    },
    async readRoom(code) {
      const r = m.rooms.get(code);
      return r ? structuredClone(r) : null;
    },
    async withRoom(code, fn) {
      const prev = m.locks.get(code) ?? Promise.resolve();
      const run = prev.then(async () => {
        const r = m.rooms.get(code);
        if (!r) throw new NotFound("Room not found");
        const { state, out } = await fn(structuredClone(r.state), r.version);
        if (!state) return { out, version: r.version, changed: false };
        r.state = structuredClone(state);
        r.version += 1;
        return { out, version: r.version, changed: true };
      });
      m.locks.set(code, run.catch(() => undefined));
      return run;
    },
    async touch(code, playerId) {
      m.seen.set(`${code}:${playerId}`, Date.now());
    },
    async onlineSince(code, seconds) {
      const out = new Set<string>();
      for (const [k, t] of m.seen) if (k.startsWith(code + ":") && Date.now() - t < seconds * 1000) out.add(k.slice(code.length + 1));
      return out;
    },
    async addReaction(code, playerId, kind, cooldownMs, target) {
      const key = `${code}:${playerId}`;
      if (Date.now() - (m.lastReaction.get(key) ?? 0) < cooldownMs) return null;
      m.lastReaction.set(key, Date.now());
      const r = { id: m.nextId++, playerId, kind, at: Date.now(), target: target ?? null };
      m.reactions.set(code, [...(m.reactions.get(code) ?? []).filter((x) => Date.now() - x.at < 60_000), r]);
      return r;
    },
    async recentReactions(code, ms) {
      return (m.reactions.get(code) ?? []).filter((x) => Date.now() - x.at < ms);
    },
  };
}

let store: Store | null = null;
export function getStore(): Store {
  if (store) return store;
  const url = process.env.DATABASE_URL;
  if (!url && process.env.VERCEL) throw new Error("DATABASE_URL is not set: add your Supabase connection string in Vercel");
  store = url ? pgStore(url) : memStore();
  return store;
}
