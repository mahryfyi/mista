-- Cities game: rooms (v2) and their lifecycle (v3). Paste this whole file into the Supabase SQL
-- editor and run it.
-- Safe to run again: it only creates what is missing and never deletes data.

-- ---------- Tables ----------

create table if not exists rooms (
  code         text primary key,                 -- 4 uppercase letters, no O/I/L
  start_letter text not null,
  created_at   timestamptz not null default now()
);

create table if not exists players (
  id        uuid primary key default gen_random_uuid(),
  room_code text not null references rooms (code) on delete cascade,
  name      text not null check (name = btrim(name) and char_length(name) between 1 and 20),
  seat      int  not null,                       -- 0, 1, 2... in join order
  unique (room_code, seat)                       -- two people can't take the same seat
);

-- Secret per-player tokens. No policies below, so browsers can never read this table.
create table if not exists player_tokens (
  player_id uuid primary key references players (id) on delete cascade,
  token     text not null
);

create table if not exists moves (
  id         bigint generated always as identity primary key,
  room_code  text not null references rooms (code) on delete cascade,
  seq        int  not null,                      -- 1, 2, 3... per room
  player_id  uuid not null references players (id),  -- whose turn it was
  kind       text not null check (kind in ('city', 'pass')),
  city       text,
  normalised text,
  letter     text,
  manual     boolean not null default false,
  at         timestamptz not null default now(),
  unique (room_code, seq)                        -- two simultaneous moves can't both win
);

-- ---------- Row-level security ----------
-- Browsers (anon key) may only read. The server uses the secret key, which bypasses RLS.

alter table rooms         enable row level security;
alter table players       enable row level security;
alter table player_tokens enable row level security;
alter table moves         enable row level security;

drop policy if exists "anyone can read rooms" on rooms;
create policy "anyone can read rooms" on rooms for select using (true);

drop policy if exists "anyone can read players" on players;
create policy "anyone can read players" on players for select using (true);

drop policy if exists "anyone can read moves" on moves;
create policy "anyone can read moves" on moves for select using (true);

-- player_tokens: deliberately no policies at all.

-- ---------- Grants ----------
-- Newer Supabase projects don't expose new tables to the API automatically, so say it
-- explicitly. Browsers get read-only access to three tables and nothing on player_tokens.

grant select on rooms, players, moves to anon, authenticated;
grant all on rooms, players, player_tokens, moves to service_role;

-- ---------- Live updates ----------

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'players'
  ) then
    alter publication supabase_realtime add table players;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'moves'
  ) then
    alter publication supabase_realtime add table moves;
  end if;
end $$;

-- ---------- v3: lobby ----------
-- rooms.started_at: when the host pressed Start. null = still in the lobby.

do $$
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'rooms' and column_name = 'started_at'
  ) then
    alter table rooms add column started_at timestamptz;
    -- Rooms from before the lobby count as started. Only here, inside the "first time" check:
    -- running this file again must not start the rooms that are waiting.
    update rooms set started_at = created_at;
    -- The v2 app doesn't know this column, so its new rooms start at once. v3 inserts null.
    alter table rooms alter column started_at set default now();
  end if;

  -- Start (and later, end) is a change to the room row, so browsers need to hear about it.
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'rooms'
  ) then
    alter publication supabase_realtime add table rooms;
  end if;
end $$;

-- ---------- v3: leaving and ending ----------
-- players.left_at: they left; their seat is skipped. rooms.ended_at: the game is over.
-- rooms.ended_by: the host who ended it (null when the game ended by itself).

alter table players add column if not exists left_at timestamptz;
alter table rooms add column if not exists ended_at timestamptz;
alter table rooms add column if not exists ended_by uuid references players (id) on delete set null;

-- ---------- v3: rejoining a lost seat ----------
-- rejoin_requests: "someone wants this seat back". Everyone can read it, so players can be asked;
-- it holds no secrets. rejoin_secrets: proves who asked. No policies, so browsers never read it.

create table if not exists rejoin_requests (
  id         uuid primary key default gen_random_uuid(),
  room_code  text not null references rooms (code) on delete cascade,
  player_id  uuid not null references players (id) on delete cascade,  -- the seat asked for
  status     text not null default 'pending'
             check (status in ('pending', 'approved', 'declined', 'claiming', 'claimed', 'cancelled')),
  created_at timestamptz not null default now()
);

create table if not exists rejoin_secrets (
  request_id uuid primary key references rejoin_requests (id) on delete cascade,
  secret     text not null
);

alter table rejoin_requests enable row level security;
alter table rejoin_secrets  enable row level security;

drop policy if exists "anyone can read rejoin requests" on rejoin_requests;
create policy "anyone can read rejoin requests" on rejoin_requests for select using (true);

grant select on rejoin_requests to anon, authenticated;
grant all on rejoin_requests, rejoin_secrets to service_role;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'rejoin_requests'
  ) then
    alter publication supabase_realtime add table rejoin_requests;
  end if;
end $$;
