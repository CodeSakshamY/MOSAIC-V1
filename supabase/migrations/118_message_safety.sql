-- Mute, block, reports, message requests, a send limit, and who can message a project.

alter table public.scoped_messages
  add column accepted_at timestamptz,
  add column removed_at timestamptz;

update public.scoped_messages set accepted_at = created_at where accepted_at is null;

alter table public.projects
  add column message_privacy text not null default 'everyone',
  add constraint projects_message_privacy check (message_privacy in ('everyone', 'members', 'owner'));

alter table public.reports
  add column message_id uuid references public.scoped_messages (id) on delete restrict;

alter table public.reports drop constraint reports_one_target;

alter table public.reports
  add constraint reports_one_target check (
    num_nonnulls(profile_id, project_id, post_id, comment_id, opportunity_id, message_id) = 1
  );

drop policy reports_insert on public.reports;

create policy reports_insert on public.reports
for insert to authenticated
with check (
  reporter_id = (select auth.uid())
  and not private.is_suspended((select auth.uid()))
  and num_nonnulls(profile_id, project_id, post_id, comment_id, opportunity_id, message_id) = 1
);

drop policy scoped_messages_select on public.scoped_messages;

drop function private.can_read_scoped_message(text, uuid);

create function private.can_read_scoped_message(
  kind text,
  target uuid,
  author uuid,
  accepted timestamptz,
  removed timestamptz
)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
begin
  if removed is not null then
    return false;
  end if;
  if uid is not null and uid = author then
    return true;
  end if;
  if uid is not null and exists (
    select 1 from public.mutes where profile_id = uid and muted_id = author
  ) then
    return false;
  end if;
  if uid is not null and private.is_blocked(uid, author) then
    return false;
  end if;
  if accepted is null then
    return kind = 'project' and exists (
      select 1 from public.projects where id = target and owner_id = uid and removed_at is null
    );
  end if;
  if kind = 'contribution' then
    return exists (
      select 1
      from public.contribution_requests request
      join public.projects project on project.id = request.project_id
      where request.id = target
        and (request.requester_id = uid or project.owner_id = uid)
    );
  elsif kind = 'project' then
    return exists (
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
    );
  elsif kind = 'community' then
    return private.can_view_community(target, uid);
  elsif kind = 'team' then
    return exists (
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
    );
  end if;
  return false;
end;
$$;

create policy scoped_messages_select on public.scoped_messages
for select to anon, authenticated
using (private.can_read_scoped_message(context, target_id, author_id, accepted_at, removed_at));

create or replace function public.post_scoped_message(
  kind text,
  target uuid,
  body text,
  link text default null,
  attachment text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  clean_link text := nullif(btrim(link), '');
  clean_file text := nullif(btrim(attachment), '');
  clean_body text := left(btrim(body), 2000);
  owner uuid;
  privacy text := 'everyone';
  on_team boolean := false;
  accepted timestamptz := now();
begin
  if uid is null or private.is_suspended(uid) or not private.is_onboarded(uid) then
    raise exception 'Not allowed';
  end if;
  if char_length(clean_body) < 1 then
    raise exception 'Write a message';
  end if;
  if clean_link is not null and not private.is_https_url(clean_link) then
    raise exception 'Use an https link';
  end if;
  if clean_file is not null and not private.is_storage_url(clean_file) then
    raise exception 'Attach a stored photo';
  end if;
  if (
    select count(*) from public.scoped_messages
    where author_id = uid and created_at > now() - interval '10 minutes'
  ) >= 5 then
    raise exception 'Slow down';
  end if;
  if exists (
    select 1 from public.scoped_messages
    where author_id = uid and context = kind and target_id = target and scoped_messages.body = clean_body and removed_at is null
  ) then
    raise exception 'Already sent';
  end if;

  if kind = 'contribution' then
    select project.owner_id into owner
    from public.contribution_requests request
    join public.projects project on project.id = request.project_id
    where request.id = target and (request.requester_id = uid or project.owner_id = uid);
    if owner is null then
      raise exception 'Not allowed';
    end if;
  elsif kind = 'project' or kind = 'team' then
    select project.owner_id, project.message_privacy into owner, privacy
    from public.projects project
    where project.id = target and project.removed_at is null;
    if owner is null then
      raise exception 'Not allowed';
    end if;
    on_team := owner = uid or exists (
      select 1 from public.project_members member
      where member.project_id = target and member.profile_id = uid and member.status = 'active'
    );
    if kind = 'team' and not on_team then
      raise exception 'Not allowed';
    end if;
    if kind = 'project' and privacy = 'owner' and uid <> owner then
      raise exception 'Not allowed';
    end if;
    if kind = 'project' and privacy = 'members' and not on_team then
      raise exception 'Not allowed';
    end if;
    if kind = 'project' and privacy = 'everyone' and not on_team then
      accepted := null;
    end if;
  elsif kind = 'community' then
    if not private.is_community_member(target, uid) then
      raise exception 'Join the community before writing';
    end if;
    select created_by into owner from public.communities where id = target;
  else
    raise exception 'Not allowed';
  end if;

  if owner is not null and private.is_blocked(uid, owner) then
    raise exception 'Not allowed';
  end if;

  insert into public.scoped_messages (context, target_id, author_id, body, link, attachment_url, accepted_at)
  values (kind, target, uid, clean_body, clean_link, clean_file, accepted);
end;
$$;

create or replace function public.accept_message_request(message uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'Not allowed';
  end if;
  update public.scoped_messages
  set accepted_at = now()
  where id = message
    and context = 'project'
    and accepted_at is null
    and removed_at is null
    and exists (
      select 1 from public.projects
      where id = target_id and owner_id = uid and removed_at is null
    );
end;
$$;

create or replace function public.save_message_privacy(project uuid, choice text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null or choice not in ('everyone', 'members', 'owner') then
    raise exception 'Not allowed';
  end if;
  perform set_config('app.system_write', 'true', true);
  update public.projects
  set message_privacy = choice
  where id = project and owner_id = uid and removed_at is null;
end;
$$;

create or replace function public.staff_remove_report(report uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  item public.reports%rowtype;
begin
  if not private.is_staff((select auth.uid())) then
    raise exception 'Staff only';
  end if;
  select * into item from public.reports where id = report and status = 'open';
  if item.id is null then
    return;
  end if;
  perform set_config('app.system_write', 'true', true);
  if item.post_id is not null then
    update public.posts set removed_at = now() where id = item.post_id;
  end if;
  if item.project_id is not null then
    update public.projects set removed_at = now() where id = item.project_id;
  end if;
  if item.comment_id is not null then
    update public.comments set removed_at = now() where id = item.comment_id;
  end if;
  if item.opportunity_id is not null then
    update public.opportunities set is_published = false where id = item.opportunity_id;
  end if;
  if item.message_id is not null then
    update public.scoped_messages set removed_at = now() where id = item.message_id;
  end if;
  update public.reports
  set status = 'removed', reviewed_at = now(), reviewed_by = (select auth.uid())
  where id = item.id;
end;
$$;

grant execute on function public.accept_message_request(uuid) to authenticated;
grant execute on function public.save_message_privacy(uuid, text) to authenticated;
