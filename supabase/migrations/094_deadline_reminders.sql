-- Opening notifications records a reminder for a saved listing
-- whose deadline is today or within the next seven days.

alter table public.notifications drop constraint notifications_target;

alter table public.notifications
  add constraint notifications_target check (
    (type = 'new_follower' and actor_id is not null)
    or (
      type in ('comment', 'reply')
      and actor_id is not null
      and post_id is not null
      and comment_id is not null
    )
    or (
      type in (
        'contribution_request',
        'contribution_accepted',
        'contribution_rejected'
      )
      and actor_id is not null
      and project_id is not null
    )
    or (type = 'project_update' and project_id is not null and post_id is not null)
    or (type = 'community_activity' and community_id is not null)
    or (type = 'security')
    or (type = 'reaction' and actor_id is not null and post_id is not null)
    or (type = 'project_invite' and actor_id is not null and project_id is not null)
    or (type = 'reminder')
  );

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
  perform set_config('app.system_write', 'false', true);
end;
$$;

grant execute on function public.record_deadline_reminders() to authenticated;
