-- Stage 2 check: two pretend people and a stranger, inside a transaction that is undone at the end. Run it on its own.
begin;
do $$
declare a uuid := gen_random_uuid(); b uuid := gen_random_uuid(); c uuid := gen_random_uuid(); r jsonb; code text; n int;
begin
  insert into auth.users (id, email) values (a, a || '@test.invalid'), (b, b || '@test.invalid'), (c, c || '@test.invalid');
  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true); perform public.save_player('Asha', 'valentina'); r := public.make_room(3, '{}'); code := r->>'code';
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true); perform public.save_player('Ben', 'marcus'); perform public.join_room(code);
  begin perform 1 from public.games; raise exception 'BAD: games readable'; exception when insufficient_privilege then null; end;
  begin perform public.game_load(code); raise exception 'BAD: a player can load all cards'; exception when insufficient_privilege then null; end;
  begin perform public.game_save(code, 0, '{}', 0, 'playing', '[]'); raise exception 'BAD: a player can write a game'; exception when insufficient_privilege then null; end;
  set local role service_role;
  r := public.game_load(code); if r->'room'->>'code' <> code or jsonb_typeof(r->'game') <> 'null' then raise exception 'BAD: load before start %', r; end if;
  if not public.game_save(code, 0, '{"x":1}', 45000, 'playing', jsonb_build_array(jsonb_build_object('to', a, 'body', '{"for":"a"}'::jsonb), jsonb_build_object('to', b, 'body', '{"for":"b"}'::jsonb))) then raise exception 'BAD: first save'; end if;
  if public.game_save(code, 0, '{"x":9}', 0, 'playing', '[]') then raise exception 'BAD: started twice'; end if;
  if not public.game_save(code, 1, '{"x":2}', 500, 'playing', '[]') then raise exception 'BAD: second save'; end if;
  if public.game_save(code, 1, '{"x":3}', 0, 'playing', '[]') then raise exception 'BAD: old version accepted'; end if;
  r := public.game_load(code); if r->'game'->>'v' <> '2' or r->'game'->'state'->>'x' <> '2' or r->'room'->>'status' <> 'playing' or (r->'game'->>'since')::int < 0 then raise exception 'BAD: state %', r; end if;
  reset role; select count(*) into n from realtime.messages where topic in ('me:' || a, 'me:' || b); if n <> 2 then raise exception 'BAD: % private messages', n; end if;
  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  perform set_config('realtime.topic', 'me:' || b, true); select count(*) into n from realtime.messages where topic = 'me:' || b; if n <> 1 then raise exception 'BAD: cannot hear own line (%)', n; end if;
  perform set_config('realtime.topic', 'me:' || a, true); select count(*) into n from realtime.messages where topic = 'me:' || a; if n <> 0 then raise exception 'BAD: can hear someone else'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', c, 'role', 'authenticated')::text, true); perform public.save_player('Cy', 'nina');
  begin perform public.join_room(code); raise exception 'BAD: joined mid-game'; exception when others then if sqlerrm not like '%already started%' then raise; end if; end;
  set local role anon;
  begin perform public.game_load(code); raise exception 'BAD: signed-out caller'; exception when insufficient_privilege then null; end;
  reset role;
end $$;
rollback;
select 'all stage 2 checks passed' as result, (select count(*) from public.games) as games, (select count(*) from public.players) as players;
