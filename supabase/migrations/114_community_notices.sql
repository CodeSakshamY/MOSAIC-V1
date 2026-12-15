-- An announcement notifies members. An invitation notifies the person named.

create or replace function public.add_community_announcement(community uuid, label text, body text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  community_name text;
begin
  if uid is null or not private.is_community_owner(community, uid) then
    raise exception 'Only the owner can announce';
  end if;
  if char_length(btrim(label)) < 1 or char_length(btrim(body)) < 1 then
    raise exception 'Add a title and a message';
  end if;
  select name into community_name from public.communities where id = community;
  insert into public.community_announcements (community_id, title, body)
  values (community, left(btrim(label), 120), left(btrim(body), 2000));
  perform set_config('app.system_write', 'true', true);
  insert into public.notifications (recipient_id, actor_id, type, community_id, message)
  select profile_id, uid, 'community_activity', community,
    left('Announcement in ' || community_name || ': ' || left(btrim(label), 80), 200)
  from public.community_members
  where community_id = community and profile_id <> uid;
  perform set_config('app.system_write', 'false', true);
end;
$$;

create or replace function public.invite_to_community(community uuid, username text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  person uuid;
  chosen text := lower(btrim(username));
  community_name text;
begin
  if uid is null or not private.is_community_owner(community, uid) then
    raise exception 'Only the owner can invite';
  end if;
  select id into person from public.profiles
  where profiles.username = chosen and deleted_at is null;
  if person is null or person = uid then
    raise exception 'Choose another person';
  end if;
  if exists (
    select 1 from public.community_members
    where community_id = community and profile_id = person
  ) then
    raise exception 'That person is already a member';
  end if;
  select name into community_name from public.communities where id = community;
  perform set_config('app.system_write', 'true', true);
  insert into public.notifications (recipient_id, actor_id, type, community_id, message)
  values (person, uid, 'community_activity', community, left('Invitation to ' || community_name, 200));
  perform set_config('app.system_write', 'false', true);
end;
$$;

grant execute on function public.invite_to_community(uuid, text) to authenticated;
