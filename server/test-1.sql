-- Pretends to be three people inside a transaction, then undoes everything. Raises an error if any rule is broken.
begin;
do $$
declare a uuid := gen_random_uuid(); b uuid := gen_random_uuid(); c uuid := gen_random_uuid(); r jsonb; code text; ok boolean;
begin
  insert into auth.users (id, email) values (a, a || '@test.invalid'), (b, b || '@test.invalid'), (c, c || '@test.invalid');
  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  begin perform public.make_room(2, '{}'); raise exception 'BAD: table without a name'; exception when others then if sqlerrm like 'BAD%' then raise; end if; end;
  perform public.save_player('  Asha  ', 'maya'); r := public.make_room(2, '{"goal":"500","stack":false}'); code := r->>'code';
  if length(code) <> 5 or r->'opts'->>'goal' <> '500' or r->'opts'->>'stack' <> 'false' or r->'seats'->0->>'name' <> 'Asha' then raise exception 'BAD: new table %', r; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  if private.sits(code) then raise exception 'BAD: stranger counted as seated'; end if;
  perform public.save_player('Ben', 'dev'); r := public.join_room(lower(code)); r := public.join_room(code);
  if jsonb_array_length(r->'seats') <> 2 then raise exception 'BAD: join %', r; end if;
  begin perform 1 from public.rooms; raise exception 'BAD: rooms readable'; exception when insufficient_privilege then null; end;
  begin perform private.show(code); raise exception 'BAD: private readable'; exception when insufficient_privilege then null; end;
  perform set_config('request.jwt.claims', json_build_object('sub', c, 'role', 'authenticated')::text, true); perform public.save_player('Cy', 'theo');
  begin perform public.join_room(code); raise exception 'BAD: extra person let in'; exception when others then if sqlerrm not like '%full%' then raise; end if; end;
  begin perform public.join_room('ZZZZZZ'); raise exception 'BAD: joined nothing'; exception when others then if sqlerrm not like 'No table%' then raise; end if; end;
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true); perform public.leave_room();
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true); r := public.join_room(code);
  if r->>'host' <> b::text then raise exception 'BAD: host not handed on'; end if;
  perform public.leave_room();
  begin perform public.join_room(code); raise exception 'BAD: empty table still there'; exception when others then if sqlerrm not like 'No table%' then raise; end if; end;
  set local role anon;
  begin perform public.my_player(); raise exception 'BAD: signed-out caller'; exception when insufficient_privilege then null; end;
  reset role;
end $$;
rollback;
select 'all stage 1 checks passed' as result, (select count(*) from auth.users) as accounts, (select count(*) from public.rooms) as rooms;
