-- Last Card online, stage 4: dropping out and coming back. Safe to run again.
-- Each open game says "here" every ten seconds. After 25 silent seconds a player counts as away and the computer plays for them.
-- seen stays empty for a page that never says "here" (an older version), so nobody is called away by mistake.
alter table public.seats add column if not exists seen timestamptz, add column if not exists back timestamptz;

create or replace function private.show(c text) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('code', r.code, 'host', r.host, 'size', r.size, 'opts', r.opts, 'status', r.status, 'seats',
    (select coalesce(jsonb_agg(jsonb_build_object('seat', s.seat, 'player', s.player, 'name', p.name, 'look', p.look,
      'away', coalesce(s.seen < now() - interval '25 seconds', false),
      'fresh', greatest(0, coalesce(20000 - (extract(epoch from now() - s.back) * 1000)::int, 0))) order by s.seat), '[]') -- how much longer somebody who just came back is left in peace
      from public.seats s join public.players p on p.id = s.player where s.code = r.code))
  from public.rooms r where r.code = c
$$;
revoke all on function private.show(text) from public, anon, authenticated;

create or replace function public.here() returns jsonb language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); s record; gone boolean;
begin
  if me is null then raise exception 'Sign in first'; end if;
  select code, seen into s from public.seats where player = me limit 1 for update;
  if not found then return null; end if;
  gone := coalesce(s.seen < now() - interval '25 seconds', false);
  update public.seats set seen = now(), back = case when gone then now() else back end where code = s.code and player = me;
  if gone then perform private.tell(s.code); end if;
  return jsonb_build_object('room', private.show(s.code), 'v', (select v from public.games where code = s.code));
end $$;
revoke all on function public.here() from public, anon;
grant execute on function public.here() to authenticated;

-- as before, but somebody who was dealt into the running game may sit down again
create or replace function public.join_room(room_code text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); c text := upper(trim(room_code)); r public.rooms; free int; again boolean := false;
begin
  if not exists (select 1 from public.players where id = me) then raise exception 'Pick a name first'; end if;
  select * into r from public.rooms where code = c for update; -- one at a time, so two people never get the same chair
  if not found then raise exception 'No table has that code'; end if;
  if not exists (select 1 from public.seats where code = c and player = me) then
    if r.status <> 'waiting' then
      again := exists (select 1 from public.games where code = c and state->'people' @> jsonb_build_array(jsonb_build_object('id', me)));
      if not again then raise exception 'That game has already started'; end if;
    end if;
    select min(i) into free from generate_series(0, r.size - 1) i where not exists (select 1 from public.seats where code = c and seat = i);
    if free is null then raise exception 'That table is full'; end if;
    perform private.leave(me, c);
    insert into public.seats (code, seat, player, seen, back) values (c, free, me, case when again then now() end, case when again then now() end);
  end if;
  update public.rooms set seen = now() where code = c;
  perform private.tell(c);
  return private.show(c);
end $$;
revoke all on function public.join_room(text) from public, anon;
grant execute on function public.join_room(text) to authenticated;
