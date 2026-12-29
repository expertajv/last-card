-- Last Card online, stage 2: the games themselves. Safe to run again. Needs 1-tables.sql.
-- Only the server function (service_role) can read or change a game: players never can, because it holds everybody's cards.
create table if not exists public.games (
  code text primary key references public.rooms on delete cascade,
  v int not null default 1,
  state jsonb not null,
  wait int not null default 0,
  at timestamptz not null default clock_timestamp()
);
alter table public.games enable row level security;
revoke all on public.games from public, anon, authenticated;

alter table public.players drop constraint if exists players_look_check;
alter table public.players add constraint players_look_check check (look in ('arthur','maya','theo','elena','dev','clara','zara','nina','sofia','marcus','valentina'));

create or replace function public.game_load(c text) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('room', private.show(c), 'game', (select jsonb_build_object('v', g.v, 'state', g.state, 'wait', g.wait, 'since', (extract(epoch from clock_timestamp() - g.at) * 1000)::int) from public.games g where g.code = c))
$$;
-- saves only if nobody else moved first, then tells each player their own view in the same step
create or replace function public.game_save(c text, old_v int, new_state jsonb, new_wait int, new_status text, msgs jsonb) returns boolean language plpgsql security definer set search_path = '' as $$
declare m jsonb; was text; n int;
begin
  select status into was from public.rooms where code = c for update;
  if not found then return false; end if;
  if old_v = 0 then insert into public.games (code, v, state, wait) values (c, 1, new_state, new_wait) on conflict (code) do nothing;
  else update public.games set v = old_v + 1, state = new_state, wait = new_wait, at = clock_timestamp() where code = c and v = old_v; end if;
  get diagnostics n = row_count;
  if n = 0 then return false; end if;
  update public.rooms set seen = now(), status = new_status where code = c;
  for m in select * from jsonb_array_elements(msgs) loop perform realtime.send(m->'body', 'game', 'me:' || (m->>'to'), true); end loop;
  if was is distinct from new_status then perform private.tell(c); end if;
  return true;
end $$;
revoke all on function public.game_load(text), public.game_save(text, int, jsonb, int, text, jsonb) from public, anon, authenticated;
grant execute on function public.game_load(text), public.game_save(text, int, jsonb, int, text, jsonb) to service_role;

-- a private line to each player: nobody else can listen in
drop policy if exists "hear your own cards" on realtime.messages;
create policy "hear your own cards" on realtime.messages for select to authenticated
  using (realtime.topic() = 'me:' || (select auth.uid())::text);
