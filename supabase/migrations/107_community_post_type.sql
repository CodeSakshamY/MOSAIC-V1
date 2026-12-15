-- The community post kind has to be stored as the post type enum.

create or replace function public.add_community_post(community uuid, kind text, title text, body text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  created uuid;
begin
  if uid is null or private.is_suspended(uid) or not private.is_onboarded(uid) then
    raise exception 'Not allowed';
  end if;
  if kind not in ('idea', 'help') then
    raise exception 'Choose a post or a question';
  end if;
  if char_length(btrim(title)) < 3 or char_length(btrim(body)) < 1 then
    raise exception 'Add a title and some text';
  end if;
  if not exists (
    select 1 from public.community_members
    where community_id = community and profile_id = uid
  ) then
    raise exception 'Join the community before posting';
  end if;

  perform set_config('app.system_write', 'true', true);
  insert into public.posts (author_id, type, title, content, visibility, is_demo)
  values (uid, kind::public.post_type, left(btrim(title), 160), left(btrim(body), 8000), 'public', false)
  returning id into created;
  insert into public.community_posts (community_id, post_id)
  values (community, created);
  perform set_config('app.system_write', 'false', true);
end;
$$;
