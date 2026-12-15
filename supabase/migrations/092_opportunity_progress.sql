-- A person can record their own progress on a listing they can see.

alter table public.opportunity_saves
  add column progress text not null default 'saved';

alter table public.opportunity_saves
  add constraint opportunity_saves_progress
  check (progress in ('saved', 'applied', 'shortlisted', 'completed'));

create or replace function public.set_opportunity_progress(target uuid, choice text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null or private.is_suspended(uid) then
    raise exception 'Not allowed';
  end if;
  if choice not in ('saved', 'applied', 'shortlisted', 'completed') then
    raise exception 'Unknown progress';
  end if;
  if not exists (
    select 1
    from public.opportunities
    where id = target
      and is_published
      and removed_at is null
  ) then
    raise exception 'Listing is not available';
  end if;

  insert into public.opportunity_saves (opportunity_id, profile_id, progress)
  values (target, uid, choice)
  on conflict (opportunity_id, profile_id)
  do update set progress = excluded.progress;
end;
$$;

grant execute on function public.set_opportunity_progress(uuid, text) to authenticated;
