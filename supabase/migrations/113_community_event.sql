-- The owner can create a workshop from the community page and list it there.

create or replace function public.create_community_event(
  community uuid,
  label text,
  body text,
  link text,
  event_slug text,
  start_on date,
  online boolean
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  created uuid;
  organiser text;
begin
  if uid is null or not private.is_community_owner(community, uid) then
    raise exception 'Only the owner can create an event';
  end if;
  if char_length(btrim(label)) < 3 or char_length(btrim(body)) < 1 then
    raise exception 'Add a title and a description';
  end if;
  if not private.is_https_url(btrim(link)) or not private.is_slug(event_slug) or start_on is null then
    raise exception 'Add an https link, a slug, and a date';
  end if;
  select coalesce(nullif(btrim(display_name), ''), 'A builder') into organiser
  from public.profiles where id = uid;
  perform set_config('app.system_write', 'true', true);
  insert into public.opportunities (
    title, slug, organizer, description, category, official_url, start_date, is_online,
    is_published, is_verified, is_demo, created_by
  )
  values (
    left(btrim(label), 160),
    event_slug,
    left(organiser, 120),
    left(btrim(body), 8000),
    'workshop',
    btrim(link),
    start_on,
    coalesce(online, false),
    true,
    false,
    false,
    uid
  )
  returning id into created;
  insert into public.community_events (community_id, opportunity_id)
  values (community, created);
  perform set_config('app.system_write', 'false', true);
end;
$$;

grant execute on function public.create_community_event(uuid, text, text, text, text, date, boolean) to authenticated;
