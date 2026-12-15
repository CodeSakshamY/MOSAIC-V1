-- A community page can hold posts, questions, projects, and events.

create table public.community_projects (
  community_id uuid not null references public.communities (id) on delete cascade,
  project_id uuid not null references public.projects (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (community_id, project_id)
);

create table public.community_events (
  community_id uuid not null references public.communities (id) on delete cascade,
  opportunity_id uuid not null references public.opportunities (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (community_id, opportunity_id)
);

alter table public.community_projects enable row level security;
alter table public.community_events enable row level security;

create policy community_projects_select on public.community_projects
for select to anon, authenticated
using (private.can_view_community(community_id, (select auth.uid())));

create policy community_events_select on public.community_events
for select to anon, authenticated
using (private.can_view_community(community_id, (select auth.uid())));

grant select on public.community_projects to anon, authenticated;
grant select on public.community_events to anon, authenticated;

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
  values (uid, kind, left(btrim(title), 160), left(btrim(body), 8000), 'public', false)
  returning id into created;
  insert into public.community_posts (community_id, post_id)
  values (community, created);
  perform set_config('app.system_write', 'false', true);
end;
$$;

create or replace function public.link_community_project(community uuid, project uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null or not private.is_community_owner(community, uid) then
    raise exception 'Only the owner can link a project';
  end if;
  if not exists (
    select 1 from public.projects
    where id = project and visibility = 'public' and removed_at is null
  ) then
    raise exception 'Choose a public project';
  end if;
  insert into public.community_projects (community_id, project_id)
  values (community, project)
  on conflict do nothing;
end;
$$;

create or replace function public.link_community_event(community uuid, opportunity uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null or not private.is_community_owner(community, uid) then
    raise exception 'Only the owner can link an event';
  end if;
  if not exists (
    select 1 from public.opportunities
    where id = opportunity
      and is_published
      and removed_at is null
      and category in ('workshop', 'maker_event')
  ) then
    raise exception 'Choose a published event';
  end if;
  insert into public.community_events (community_id, opportunity_id)
  values (community, opportunity)
  on conflict do nothing;
end;
$$;

grant execute on function public.add_community_post(uuid, text, text, text) to authenticated;
grant execute on function public.link_community_project(uuid, uuid) to authenticated;
grant execute on function public.link_community_event(uuid, uuid) to authenticated;
