-- Saved events also remind the person when the date is today or within seven days.

create or replace function public.record_deadline_reminders()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null or private.is_suspended(uid) then
    return;
  end if;

  perform set_config('app.system_write', 'true', true);
  insert into public.notifications (recipient_id, type, message)
  select
    uid,
    'reminder',
    left(
      'Deadline ' || to_char(o.deadline at time zone 'utc', 'YYYY-MM-DD') || ' for ' || o.title,
      200
    )
  from public.opportunity_saves s
  join public.opportunities o on o.id = s.opportunity_id
  where s.profile_id = uid
    and o.deadline is not null
    and o.is_published
    and o.removed_at is null
    and (o.deadline at time zone 'utc')::date >= (now() at time zone 'utc')::date
    and (o.deadline at time zone 'utc')::date <= (now() at time zone 'utc')::date + 7
    and not exists (
      select 1
      from public.notifications n
      where n.recipient_id = uid
        and n.type = 'reminder'
        and n.message = left(
          'Deadline ' || to_char(o.deadline at time zone 'utc', 'YYYY-MM-DD') || ' for ' || o.title,
          200
        )
    );

  insert into public.notifications (recipient_id, type, message)
  select
    uid,
    'reminder',
    left(
      'Event ' || to_char(o.start_date at time zone 'utc', 'YYYY-MM-DD') || ' for ' || o.title,
      200
    )
  from public.opportunity_saves s
  join public.opportunities o on o.id = s.opportunity_id
  where s.profile_id = uid
    and o.start_date is not null
    and o.category in ('workshop', 'maker_event')
    and o.is_published
    and o.removed_at is null
    and (o.start_date at time zone 'utc')::date >= (now() at time zone 'utc')::date
    and (o.start_date at time zone 'utc')::date <= (now() at time zone 'utc')::date + 7
    and not exists (
      select 1
      from public.notifications n
      where n.recipient_id = uid
        and n.type = 'reminder'
        and n.message = left(
          'Event ' || to_char(o.start_date at time zone 'utc', 'YYYY-MM-DD') || ' for ' || o.title,
          200
        )
    );
  perform set_config('app.system_write', 'false', true);
end;
$$;
