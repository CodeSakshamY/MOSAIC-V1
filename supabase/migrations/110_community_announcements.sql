-- Announcements, a two-choice poll, and resource links from any member.

create or replace function public.add_community_resource(community uuid, label text, link text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null or not private.is_community_member(community, uid) then
    raise exception 'Only a member can add a resource';
  end if;
  if char_length(btrim(label)) < 1 or not private.is_https_url(btrim(link)) then
    raise exception 'Add a title and an https link';
  end if;
  insert into public.community_resources (community_id, created_by, title, url)
  values (community, uid, left(btrim(label), 80), btrim(link));
end;
$$;

create table public.community_announcements (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references public.communities (id) on delete cascade,
  title text not null,
  body text not null,
  created_at timestamptz not null default now(),
  constraint community_announcements_title_length check (char_length(title) between 1 and 120),
  constraint community_announcements_body_length check (char_length(body) between 1 and 2000)
);

create table public.community_polls (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references public.communities (id) on delete cascade,
  question text not null,
  option_a text not null,
  option_b text not null,
  created_at timestamptz not null default now(),
  constraint community_polls_question_length check (char_length(question) between 1 and 160),
  constraint community_polls_option_length check (
    char_length(option_a) between 1 and 80 and char_length(option_b) between 1 and 80
  )
);

create table public.community_poll_votes (
  poll_id uuid not null references public.community_polls (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  choice text not null,
  created_at timestamptz not null default now(),
  primary key (poll_id, profile_id),
  constraint community_poll_votes_choice check (choice in ('a', 'b'))
);

alter table public.community_announcements enable row level security;
alter table public.community_polls enable row level security;
alter table public.community_poll_votes enable row level security;

create policy community_announcements_select on public.community_announcements
for select to anon, authenticated
using (private.can_view_community(community_id, (select auth.uid())));

create policy community_polls_select on public.community_polls
for select to anon, authenticated
using (private.can_view_community(community_id, (select auth.uid())));

create policy community_poll_votes_select on public.community_poll_votes
for select to anon, authenticated
using (
  exists (
    select 1 from public.community_polls
    where id = poll_id and private.can_view_community(community_id, (select auth.uid()))
  )
);

grant select on public.community_announcements to anon, authenticated;
grant select on public.community_polls to anon, authenticated;
grant select on public.community_poll_votes to anon, authenticated;

create or replace function public.add_community_announcement(community uuid, label text, body text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null or not private.is_community_owner(community, uid) then
    raise exception 'Only the owner can announce';
  end if;
  insert into public.community_announcements (community_id, title, body)
  values (community, left(btrim(label), 120), left(btrim(body), 2000));
end;
$$;

create or replace function public.add_community_poll(community uuid, question text, option_a text, option_b text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null or not private.is_community_owner(community, uid) then
    raise exception 'Only the owner can open a poll';
  end if;
  insert into public.community_polls (community_id, question, option_a, option_b)
  values (community, left(btrim(question), 160), left(btrim(option_a), 80), left(btrim(option_b), 80));
end;
$$;

create or replace function public.vote_community_poll(poll uuid, choice text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  community uuid;
begin
  if uid is null or choice not in ('a', 'b') then
    raise exception 'Not allowed';
  end if;
  select community_id into community from public.community_polls where id = poll;
  if community is null or not private.is_community_member(community, uid) then
    raise exception 'Only a member can vote';
  end if;
  insert into public.community_poll_votes (poll_id, profile_id, choice)
  values (poll, uid, choice)
  on conflict (poll_id, profile_id) do update set choice = excluded.choice;
end;
$$;

grant execute on function public.add_community_announcement(uuid, text, text) to authenticated;
grant execute on function public.add_community_poll(uuid, text, text, text) to authenticated;
grant execute on function public.vote_community_poll(uuid, text) to authenticated;
