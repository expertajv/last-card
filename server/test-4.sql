-- Stage 4 check: two pretend people and a stranger, inside a transaction that is undone at the end. Run it on its own.
begin;
do $$
declare a uuid := gen_random_uuid(); b uuid := gen_random_uuid(); c uuid := gen_random_uuid(); r jsonb; code text; n int; m int;
begin
  insert into auth.users (id, email) values (a, a || '@test.invalid'), (b, b || '@test.invalid'), (c, c || '@test.invalid');
  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true); perform public.save_player('Asha', 'zara');
  if public.here() is not null then raise exception 'BAD: here without a seat'; end if; r := public.make_room(3, '{}'); code := r->>'code';
  if r->'seats'->0->>'away' <> 'false' then raise exception 'BAD: a page that never says here is called away'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true); perform public.save_player('Ben', 'marcus'); perform public.join_room(code);
  r := public.here(); if r->'room'->>'code' <> code or jsonb_array_length(r->'room'->'seats') <> 2 or r->'room'->'seats'->1->>'away' <> 'false' or r->'room'->'seats'->1->>'fresh' <> '0' then raise exception 'BAD: here %', r; end if;
  reset role; update public.seats set seen = now() - interval '40 seconds' where player = b;
  if not public.game_save(code, 0, jsonb_build_object('people', jsonb_build_array(jsonb_build_object('id', a), jsonb_build_object('id', b))), 0, 'playing', '[]') then raise exception 'BAD: save'; end if;
  r := public.game_load(code); if r->'room'->'seats'->1->>'away' <> 'true' or r->'room'->'seats'->0->>'away' <> 'false' then raise exception 'BAD: not away %', r; end if;
  select count(*) into n from realtime.messages where topic = 'room:' || code;
  set local role authenticated; r := public.here(); if r->'room'->'seats'->1->>'away' <> 'false' or (r->'room'->'seats'->1->>'fresh')::int < 19000 or r->>'v' <> '1' then raise exception 'BAD: back %', r; end if; perform public.here();
  reset role; select count(*) into m from realtime.messages where topic = 'room:' || code; if m <> n + 1 then raise exception 'BAD: told % times', m - n; end if;
  set local role authenticated; perform public.leave_room(); r := public.join_room(code); if jsonb_array_length(r->'seats') <> 2 then raise exception 'BAD: could not sit down again'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', c, 'role', 'authenticated')::text, true); perform public.save_player('Cy', 'nina');
  begin perform public.join_room(code); raise exception 'BAD: a stranger joined mid-game'; exception when others then if sqlerrm not like '%already started%' then raise; end if; end;
  begin perform private.show(code); raise exception 'BAD: a player can call show'; exception when insufficient_privilege then null; end;
  set local role anon; begin perform public.here(); raise exception 'BAD: signed-out caller'; exception when insufficient_privilege then null; end;
  reset role;
end $$;
rollback;
select 'all stage 4 checks passed' as result, (select count(*) from public.players) as players;
