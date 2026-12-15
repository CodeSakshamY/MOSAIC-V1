-- Join a public community, or follow it without becoming a member.

create table public.community_follows (
  community_id uuid not null references public.communities (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (community_id, profile_id)
);

alter table public.community_follows enable row level security;

create policy community_follows_select on public.community_follows
for select to anon, authenticated
using (private.can_view_community(community_id, (select auth.uid())));

grant select on public.community_follows to anon, authenticated;

create or replace function public.join_community(community uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null or not private.is_onboarded(uid) or private.is_suspended(uid) then
    raise exception 'Not allowed';
  end if;
  if not exists (
    select 1 from public.communities
    where id = community
      and membership = 'public'
      and visibility = 'public'
      and removed_at is null
  ) then
    raise exception 'This community is not open to join';
  end if;
  perform set_config('app.system_write', 'true', true);
  insert into public.community_members (community_id, profile_id, role)
  values (community, uid, 'member')
  on conflict (community_id, profile_id) do nothing;
end;
$$;

create or replace function public.toggle_community_follow(community uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null or not private.can_view_community(community, uid) then
    raise exception 'Not allowed';
  end if;
  if exists (
    select 1 from public.community_follows
    where community_id = community and profile_id = uid
  ) then
    delete from public.community_follows
    where community_id = community and profile_id = uid;
  else
    insert into public.community_follows (community_id, profile_id)
    values (community, uid);
  end if;
end;
$$;

grant execute on function public.join_community(uuid) to authenticated;
grant execute on function public.toggle_community_follow(uuid) to authenticated;
