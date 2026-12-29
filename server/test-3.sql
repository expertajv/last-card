-- Stage 3 check: two pretend people at one table and a stranger at another, inside a transaction that is undone at the end. Run it on its own.
begin;
do $$
declare a uuid := gen_random_uuid(); b uuid := gen_random_uuid(); d uuid := gen_random_uuid(); c uuid := gen_random_uuid(); r jsonb; code text; n int;
begin
  insert into auth.users (id, email) values (a, a || '@test.invalid'), (b, b || '@test.invalid'), (c, c || '@test.invalid'), (d, d || '@test.invalid');
  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true); perform public.save_player('Asha', 'zara'); r := public.make_room(4, '{}'); code := r->>'code';
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true); perform public.save_player('Ben', 'marcus'); perform public.join_room(code);
  perform set_config('request.jwt.claims', json_build_object('sub', d, 'role', 'authenticated')::text, true); perform public.save_player('Dia', 'nina'); perform public.join_room(code);
  perform set_config('request.jwt.claims', json_build_object('sub', c, 'role', 'authenticated')::text, true); perform public.save_player('Cy', 'clara'); perform public.make_room(2, '{}');
  perform public.voice_note(a, '{"x":"stranger"}'); perform public.voice_note(null, '{"x":"stranger"}');
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  perform public.voice_note(b, '{"x":"one","from":"fake"}'); perform public.voice_note(null, '{"x":"all"}'); perform public.voice_note(c, '{"x":"outside"}');
  begin perform public.voice_note(b, jsonb_build_object('x', repeat('y', 17000))); raise exception 'BAD: huge note'; exception when others then if sqlerrm not like '%not valid%' then raise; end if; end;
  reset role;
  select count(*) into n from realtime.messages where event = 'voice' and topic = 'me:' || b; if n <> 2 then raise exception 'BAD: b got %', n; end if;
  select count(*) into n from realtime.messages where event = 'voice' and topic = 'me:' || d; if n <> 1 then raise exception 'BAD: d got %', n; end if;
  select count(*) into n from realtime.messages where event = 'voice' and topic in ('me:' || a, 'me:' || c); if n <> 0 then raise exception 'BAD: crossed tables or came back (%)', n; end if;
  select count(*) into n from realtime.messages where event = 'voice' and topic = 'me:' || b and payload->>'from' = a::text and payload->>'code' = code; if n <> 2 then raise exception 'BAD: sender not stamped'; end if;
  set local role authenticated; perform public.leave_room(); perform public.voice_note(b, '{"x":"left"}'); reset role;
  select count(*) into n from realtime.messages where event = 'voice' and topic = 'me:' || b; if n <> 2 then raise exception 'BAD: heard someone who left'; end if;
  set local role anon;
  begin perform public.voice_note(b, '{}'); raise exception 'BAD: signed-out caller'; exception when insufficient_privilege then null; end;
  reset role;
end $$;
rollback;
select 'all stage 3 checks passed' as result, (select count(*) from public.players) as players;
