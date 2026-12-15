-- Messages stay on a request, a project, a community, or a project team.
-- There is no private inbox between two people.

create table public.scoped_messages (
  id uuid primary key default gen_random_uuid(),
  context text not null,
  target_id uuid not null,
  author_id uuid not null references public.profiles (id) on delete cascade,
  body text not null,
  created_at timestamptz not null default now(),
  constraint scoped_messages_context check (context in ('contribution', 'project', 'community', 'team')),
  constraint scoped_messages_body_length check (char_length(body) between 1 and 2000)
);

create index scoped_messages_target_idx
  on public.scoped_messages (context, target_id, created_at);

alter table public.scoped_messages enable row level security;

create policy scoped_messages_select on public.scoped_messages
for select to anon, authenticated
using (
  case context
    when 'contribution' then exists (
      select 1
      from public.contribution_requests request
      join public.projects project on project.id = request.project_id
      where request.id = target_id
        and (request.requester_id = (select auth.uid()) or project.owner_id = (select auth.uid()))
    )
    when 'project' then exists (
      select 1 from public.projects project
      where project.id = target_id
        and project.removed_at is null
        and (
          project.visibility = 'public'
          or project.owner_id = (select auth.uid())
          or exists (
            select 1 from public.project_members member
            where member.project_id = project.id
              and member.profile_id = (select auth.uid())
              and member.status = 'active'
          )
        )
    )
    when 'community' then private.can_view_community(target_id, (select auth.uid()))
    when 'team' then exists (
      select 1 from public.projects project
      where project.id = target_id
        and project.removed_at is null
        and (
          project.owner_id = (select auth.uid())
          or exists (
            select 1 from public.project_members member
            where member.project_id = project.id
              and member.profile_id = (select auth.uid())
              and member.status = 'active'
          )
        )
    )
    else false
  end
);

grant select on public.scoped_messages to anon, authenticated;

create or replace function public.post_scoped_message(kind text, target uuid, body text)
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
  if char_length(btrim(body)) < 1 then
    raise exception 'Write a message';
  end if;
  if kind = 'contribution' then
    if not exists (
      select 1
      from public.contribution_requests request
      join public.projects project on project.id = request.project_id
      where request.id = target
        and (request.requester_id = uid or project.owner_id = uid)
    ) then
      raise exception 'Not allowed';
    end if;
  elsif kind = 'project' then
    if not exists (
      select 1 from public.projects project
      where project.id = target
        and project.removed_at is null
        and (
          project.visibility = 'public'
          or project.owner_id = uid
          or exists (
            select 1 from public.project_members member
            where member.project_id = project.id and member.profile_id = uid and member.status = 'active'
          )
        )
    ) then
      raise exception 'Not allowed';
    end if;
  elsif kind = 'community' then
    if not private.is_community_member(target, uid) then
      raise exception 'Join the community before writing';
    end if;
  elsif kind = 'team' then
    if not exists (
      select 1 from public.projects project
      where project.id = target
        and project.removed_at is null
        and (
          project.owner_id = uid
          or exists (
            select 1 from public.project_members member
            where member.project_id = project.id and member.profile_id = uid and member.status = 'active'
          )
        )
    ) then
      raise exception 'Not allowed';
    end if;
  else
    raise exception 'Not allowed';
  end if;
  insert into public.scoped_messages (context, target_id, author_id, body)
  values (kind, target, uid, left(btrim(body), 2000));
end;
$$;

grant execute on function public.post_scoped_message(text, uuid, text) to authenticated;
