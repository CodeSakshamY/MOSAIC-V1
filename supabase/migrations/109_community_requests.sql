-- Restricted communities take a join request. The owner can write guidelines.

alter table public.communities
  add column guidelines text;

alter table public.communities
  add constraint communities_guidelines_length
  check (guidelines is null or char_length(guidelines) between 1 and 2000);

create table public.community_requests (
  community_id uuid not null references public.communities (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (community_id, profile_id)
);

alter table public.community_requests enable row level security;

create policy community_requests_select on public.community_requests
for select to authenticated
using (
  profile_id = (select auth.uid())
  or private.is_community_owner(community_id, (select auth.uid()))
);

grant select on public.community_requests to authenticated;

create or replace function private.block_restricted_self_join()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if private.is_trusted_writer() or new.role <> 'member' then
    return new;
  end if;
  if exists (
    select 1 from public.communities
    where id = new.community_id and membership = 'restricted'
  ) then
    raise exception 'Joining needs approval';
  end if;
  return new;
end;
$$;

create trigger community_members_bi_restricted
before insert on public.community_members
for each row
execute function private.block_restricted_self_join();

create or replace function public.save_community_guidelines(community uuid, body text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  clean text := nullif(btrim(body), '');
begin
  if uid is null or not private.is_community_owner(community, uid) then
    raise exception 'Only the owner can write the guidelines';
  end if;
  if clean is not null and char_length(clean) > 2000 then
    raise exception 'The guidelines are too long';
  end if;
  perform set_config('app.system_write', 'true', true);
  update public.communities set guidelines = clean where id = community;
  perform set_config('app.system_write', 'false', true);
end;
$$;

create or replace function public.request_to_join(community uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null or private.is_suspended(uid) or not private.is_onboarded(uid) then
    raise exception 'Not allowed';
  end if;
  if not exists (
    select 1 from public.communities
    where id = community and membership = 'restricted' and removed_at is null and visibility = 'public'
  ) then
    raise exception 'This community is not taking requests';
  end if;
  if exists (
    select 1 from public.community_members
    where community_id = community and profile_id = uid
  ) then
    return;
  end if;
  insert into public.community_requests (community_id, profile_id)
  values (community, uid)
  on conflict do nothing;
end;
$$;

create or replace function public.accept_community_request(community uuid, person uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null or not private.is_community_owner(community, uid) then
    raise exception 'Only the owner can accept a request';
  end if;
  if not exists (
    select 1 from public.community_requests
    where community_id = community and profile_id = person
  ) then
    raise exception 'That request was not found';
  end if;
  perform set_config('app.system_write', 'true', true);
  insert into public.community_members (community_id, profile_id, role)
  values (community, person, 'member')
  on conflict (community_id, profile_id) do nothing;
  delete from public.community_requests
  where community_id = community and profile_id = person;
  perform set_config('app.system_write', 'false', true);
end;
$$;

grant execute on function public.save_community_guidelines(uuid, text) to authenticated;
grant execute on function public.request_to_join(uuid) to authenticated;
grant execute on function public.accept_community_request(uuid, uuid) to authenticated;
