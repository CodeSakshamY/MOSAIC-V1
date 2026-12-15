-- The announcer can write what happened after an event and point at one public project.

alter table public.opportunities
  add column summary text,
  add column showcase_project_id uuid references public.projects (id) on delete set null;

alter table public.opportunities
  add constraint opportunities_summary_length
  check (summary is null or char_length(summary) between 1 and 2000);

create or replace function public.set_event_followup(target uuid, note text, project uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  clean text := nullif(btrim(note), '');
begin
  if uid is null or private.is_suspended(uid) then
    raise exception 'Not allowed';
  end if;
  if clean is not null and char_length(clean) > 2000 then
    raise exception 'The summary is too long';
  end if;
  if project is not null and not exists (
    select 1
    from public.projects
    where id = project
      and owner_id = uid
      and visibility = 'public'
      and removed_at is null
  ) then
    raise exception 'Choose one of your public projects';
  end if;

  perform set_config('app.system_write', 'true', true);
  update public.opportunities
  set summary = clean,
      showcase_project_id = project
  where id = target
    and created_by = uid
    and category in ('workshop', 'maker_event')
    and is_published
    and removed_at is null;
  if not found then
    raise exception 'That event was not updated';
  end if;
  perform set_config('app.system_write', 'false', true);
end;
$$;

grant execute on function public.set_event_followup(uuid, text, uuid) to authenticated;
