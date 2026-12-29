-- Last Card online, stage 3: voices. Safe to run again.
-- Voices go straight between the players' browsers. The database only passes on the short notes two browsers need to find each other.
-- The sender's id is filled in here, never by the sender, and a note only ever reaches people sitting at the same table.
create or replace function public.voice_note(recipient uuid, say jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); s record;
begin
  if me is null then raise exception 'Sign in first'; end if;
  if say is null or jsonb_typeof(say) <> 'object' or length(say::text) > 16000 then raise exception 'That note is not valid'; end if;
  for s in select o.player, o.code from public.seats mine join public.seats o on o.code = mine.code and o.player <> me where mine.player = me and (recipient is null or o.player = recipient) loop
    perform realtime.send(jsonb_build_object('from', me, 'code', s.code, 'say', say), 'voice', 'me:' || s.player, true);
  end loop;
end $$;
revoke all on function public.voice_note(uuid, jsonb) from public, anon;
grant execute on function public.voice_note(uuid, jsonb) to authenticated;
