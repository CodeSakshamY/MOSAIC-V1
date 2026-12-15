-- The moderator function's username argument matched the profiles column, so the insert never ran.

create or replace function public.set_community_moderator(community uuid, username text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  person uuid;
  chosen text := lower(btrim(username));
begin
  if uid is null or not private.is_community_owner(community, uid) then
    raise exception 'Only the owner can name a moderator';
  end if;
  select id into person from public.profiles
  where profiles.username = chosen and deleted_at is null;
  if person is null or person = uid then
    raise exception 'Choose another member';
  end if;
  insert into public.community_members (community_id, profile_id, role)
  values (community, person, 'moderator')
  on conflict (community_id, profile_id) do update set role = 'moderator';
end;
$$;
