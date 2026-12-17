-- Optional: the app creates these automatically on first request.
-- Tables live in their own schema (not exposed through Supabase's REST API) and have RLS on with no policies,
-- so browsers can never read hands or the Tiplu directly; only the server (DATABASE_URL) can.
create schema if not exists vandol;
create table if not exists vandol.players (id uuid primary key, token_hash text unique not null, nickname text not null, avatar text not null, created_at timestamptz not null default now());
create table if not exists vandol.rooms (code text primary key, state jsonb not null, version integer not null default 1, created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create table if not exists vandol.presence (room_code text not null, player_id uuid not null, last_seen timestamptz not null default now(), last_reaction timestamptz, primary key (room_code, player_id));
create table if not exists vandol.reactions (id bigserial primary key, room_code text not null, player_id uuid not null, kind text not null, target uuid, created_at timestamptz not null default now());
create index if not exists reactions_room_time on vandol.reactions (room_code, created_at);
alter table vandol.players enable row level security;
alter table vandol.rooms enable row level security;
alter table vandol.presence enable row level security;
alter table vandol.reactions enable row level security;
