-- Pin one community post, share a resource link, and name a moderator.

alter table public.community_posts
  add column pinned boolean not null default false;

create table public.community_resources (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references public.communities (id) on delete cascade,
  created_by uuid not null references public.profiles (id) on delete restrict,
  title text not null,
  url text not null,
  created_at timestamptz not null default now(),
  constraint community_resources_title_length check (char_length(title) between 1 and 80),
  constraint community_resources_url check (private.is_https_url(url))
);

alter table public.community_resources enable row level security;

create policy community_resources_select on public.community_resources
for select to anon, authenticated
using (private.can_view_community(community_id, (select auth.uid())));

grant select on public.community_resources to anon, authenticated;

create or replace function public.pin_community_post(community uuid, post uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null or not private.is_community_owner(community, uid) then
    raise exception 'Only the owner can pin a post';
  end if;
  if not exists (
    select 1 from public.community_posts
    where community_id = community and post_id = post
  ) then
    raise exception 'That post is not in this community';
  end if;
  update public.community_posts set pinned = false where community_id = community;
  update public.community_posts set pinned = true where community_id = community and post_id = post;
end;
$$;

create or replace function public.add_community_resource(community uuid, label text, link text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null or not private.is_community_owner(community, uid) then
    raise exception 'Only the owner can add a resource';
  end if;
  if char_length(btrim(label)) < 1 or not private.is_https_url(btrim(link)) then
    raise exception 'Add a title and an https link';
  end if;
  insert into public.community_resources (community_id, created_by, title, url)
  values (community, uid, left(btrim(label), 80), btrim(link));
end;
$$;

create or replace function public.set_community_moderator(community uuid, username text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  person uuid;
begin
  if uid is null or not private.is_community_owner(community, uid) then
    raise exception 'Only the owner can name a moderator';
  end if;
  select id into person from public.profiles
  where profiles.username = lower(btrim(username)) and deleted_at is null;
  if person is null or person = uid then
    raise exception 'Choose another member';
  end if;
  insert into public.community_members (community_id, profile_id, role)
  values (community, person, 'moderator')
  on conflict (community_id, profile_id) do update set role = 'moderator';
end;
$$;

grant execute on function public.pin_community_post(uuid, uuid) to authenticated;
grant execute on function public.add_community_resource(uuid, text, text) to authenticated;
grant execute on function public.set_community_moderator(uuid, text) to authenticated;
