-- Cities game v2.0: rooms. Paste this whole file into the Supabase SQL editor and run it once.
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
