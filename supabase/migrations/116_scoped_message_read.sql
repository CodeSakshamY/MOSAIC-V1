-- Reading one kind of message must not require access to the other tables.

create or replace function private.can_read_scoped_message(kind text, target uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select case kind
    when 'contribution' then exists (
      select 1
      from public.contribution_requests request
      join public.projects project on project.id = request.project_id
      where request.id = target
        and (request.requester_id = (select auth.uid()) or project.owner_id = (select auth.uid()))
    )
    when 'project' then exists (
      select 1 from public.projects project
      where project.id = target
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
    when 'community' then private.can_view_community(target, (select auth.uid()))
    when 'team' then exists (
      select 1 from public.projects project
      where project.id = target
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
  end;
$$;

drop policy scoped_messages_select on public.scoped_messages;

create policy scoped_messages_select on public.scoped_messages
for select to anon, authenticated
using (private.can_read_scoped_message(context, target_id));
