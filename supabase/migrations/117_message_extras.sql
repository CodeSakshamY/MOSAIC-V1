-- A message can carry an https link and a stored photo. Search uses the existing read rule.

alter table public.scoped_messages
  add column link text,
  add column attachment_url text,
  add constraint scoped_messages_link_https check (link is null or private.is_https_url(link)),
  add constraint scoped_messages_attachment_storage check (attachment_url is null or private.is_storage_url(attachment_url));

drop function public.post_scoped_message(text, uuid, text);

create function public.post_scoped_message(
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
begin
  if uid is null or private.is_suspended(uid) or not private.is_onboarded(uid) then
    raise exception 'Not allowed';
  end if;
  if char_length(btrim(body)) < 1 then
    raise exception 'Write a message';
  end if;
  if clean_link is not null and not private.is_https_url(clean_link) then
    raise exception 'Use an https link';
  end if;
  if clean_file is not null and not private.is_storage_url(clean_file) then
    raise exception 'Attach a stored photo';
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
  insert into public.scoped_messages (context, target_id, author_id, body, link, attachment_url)
  values (kind, target, uid, left(btrim(body), 2000), clean_link, clean_file);
end;
$$;

grant execute on function public.post_scoped_message(text, uuid, text, text, text) to authenticated;
