-- Last Card online, stage 1: players, tables (rooms) and seats. Safe to run again.
-- Nobody can read or write these tables directly; the functions below check who is asking.
create table if not exists public.players (
  id uuid primary key references auth.users on delete cascade,
  name text not null check (char_length(name) between 1 and 16),
  look text not null default 'maya' check (look in ('arthur','maya','theo','elena','dev')),
  made timestamptz not null default now()
);
create table if not exists public.rooms (
  code text primary key,
  host uuid not null references auth.users on delete cascade,
  size int not null check (size between 2 and 6),
  opts jsonb not null default '{}',
  status text not null default 'waiting' check (status in ('waiting','playing')),
  made timestamptz not null default now(),
  seen timestamptz not null default now()
);
create table if not exists public.seats (
  code text not null references public.rooms on delete cascade,
  seat int not null check (seat between 0 and 5),
  player uuid not null references auth.users on delete cascade,
  primary key (code, seat), unique (code, player)
);
create index if not exists seats_player on public.seats (player);
alter table public.players enable row level security;
alter table public.rooms enable row level security;
alter table public.seats enable row level security;
revoke all on public.players, public.rooms, public.seats from anon, authenticated;

create schema if not exists private;
grant usage on schema private to authenticated;

create or replace function private.sits(c text) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.seats where code = c and player = (select auth.uid()))
$$;
create or replace function private.show(c text) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('code', r.code, 'host', r.host, 'size', r.size, 'opts', r.opts, 'status', r.status, 'seats',
    (select coalesce(jsonb_agg(jsonb_build_object('seat', s.seat, 'player', s.player, 'name', p.name, 'look', p.look) order by s.seat), '[]') from public.seats s join public.players p on p.id = s.player where s.code = r.code))
  from public.rooms r where r.code = c
$$;
create or replace function private.tell(c text) returns void language sql security definer set search_path = '' as $$
  select realtime.send(jsonb_build_object('room', private.show(c)), 'room', 'room:' || c, true)
$$;
create or replace function private.leave(me uuid, keep text) returns void language plpgsql security definer set search_path = '' as $$
declare c text;
begin
  for c in select code from public.seats where player = me and code is distinct from keep loop
    delete from public.seats where code = c and player = me;
    if not exists (select 1 from public.seats where code = c) then delete from public.rooms where code = c;
    else
      update public.rooms set host = (select player from public.seats where code = c order by seat limit 1) where code = c and host = me;
      perform private.tell(c);
    end if;
  end loop;
end $$;
revoke all on all functions in schema private from public, anon, authenticated;
grant execute on function private.sits(text) to authenticated;

-- what the game may call
create or replace function public.my_player() returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('name', p.name, 'look', p.look, 'room', (select s.code from public.seats s where s.player = p.id limit 1)) from public.players p where p.id = auth.uid()
$$;
create or replace function public.save_player(new_name text, new_look text) returns void language plpgsql security definer set search_path = '' as $$
declare c text; n text := trim(regexp_replace(new_name, '[[:cntrl:][:space:]]+', ' ', 'g'));
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  if n is null or char_length(n) not between 1 and 16 then raise exception 'Pick a name of 1 to 16 letters'; end if;
  insert into public.players (id, name, look) values (auth.uid(), n, new_look) on conflict (id) do update set name = excluded.name, look = excluded.look;
  for c in select code from public.seats where player = auth.uid() loop perform private.tell(c); end loop;
end $$;
create or replace function public.make_room(room_size int, room_opts jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); c text; abc text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
begin
  if not exists (select 1 from public.players where id = me) then raise exception 'Pick a name first'; end if;
  if room_size is null or room_size not between 2 and 6 then raise exception 'A table seats 2 to 6'; end if;
  perform private.leave(me, null);
  delete from public.rooms where seen < now() - interval '1 day';
  loop
    select string_agg(substr(abc, 1 + floor(random() * 32)::int, 1), '') into c from generate_series(1, 5);
    exit when not exists (select 1 from public.rooms where code = c);
  end loop;
  insert into public.rooms (code, host, size, opts) values (c, me, room_size, jsonb_build_object(
    'stack', coalesce((room_opts->>'stack')::boolean, true), 'until', coalesce((room_opts->>'until')::boolean, false),
    'sevenZero', coalesce((room_opts->>'sevenZero')::boolean, false), 'goal', case room_opts->>'goal' when '0' then 0 when '500' then 500 else 200 end));
  insert into public.seats values (c, 0, me);
  return private.show(c);
end $$;
create or replace function public.join_room(room_code text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); c text := upper(trim(room_code)); r public.rooms; free int;
begin
  if not exists (select 1 from public.players where id = me) then raise exception 'Pick a name first'; end if;
  select * into r from public.rooms where code = c for update; -- one at a time, so two people never get the same chair
  if not found then raise exception 'No table has that code'; end if;
  if not exists (select 1 from public.seats where code = c and player = me) then
    if r.status <> 'waiting' then raise exception 'That game has already started'; end if;
    select min(i) into free from generate_series(0, r.size - 1) i where not exists (select 1 from public.seats where code = c and seat = i);
    if free is null then raise exception 'That table is full'; end if;
    perform private.leave(me, c);
    insert into public.seats values (c, free, me);
  end if;
  update public.rooms set seen = now() where code = c;
  perform private.tell(c);
  return private.show(c);
end $$;
create or replace function public.leave_room() returns void language plpgsql security definer set search_path = '' as $$
begin if auth.uid() is not null then perform private.leave(auth.uid(), null); end if; end $$;

revoke all on function public.my_player(), public.save_player(text, text), public.make_room(int, jsonb), public.join_room(text), public.leave_room() from public, anon;
grant execute on function public.my_player(), public.save_player(text, text), public.make_room(int, jsonb), public.join_room(text), public.leave_room() to authenticated;

-- live messages: only people sitting at a table hear it
drop policy if exists "hear your own table" on realtime.messages;
create policy "hear your own table" on realtime.messages for select to authenticated
  using (realtime.topic() like 'room:%' and private.sits(substr(realtime.topic(), 6)));
