-- Staff can read counts, errors, page timing, and a daily profile backup.

create table public.service_logs (
  id uuid primary key default gen_random_uuid(),
  level text not null,
  message text not null,
  path text,
  duration_ms integer,
  created_at timestamptz not null default now(),
  constraint service_logs_level check (level in ('info', 'error')),
  constraint service_logs_message_length check (char_length(message) between 1 and 200)
);

alter table public.service_logs enable row level security;

create policy service_logs_select on public.service_logs
for select to authenticated
using (private.is_staff((select auth.uid())));

grant select on public.service_logs to authenticated;

create or replace function public.record_service_log(level text, note text, path text, duration integer)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if level not in ('info', 'error') or char_length(btrim(note)) < 1 then
    return;
  end if;
  perform set_config('app.system_write', 'true', true);
  insert into public.service_logs (level, message, path, duration_ms)
  values (level, left(btrim(note), 200), nullif(left(btrim(path), 120), ''), duration);
end;
$$;

create or replace function public.backup_schedule()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select command from cron.job where jobname = 'mosaic-backup';
$$;

revoke all on function public.record_service_log(text, text, text, integer) from public, anon;
revoke all on function public.backup_schedule() from public, anon;
grant execute on function public.record_service_log(text, text, text, integer) to authenticated;
grant execute on function public.backup_schedule() to authenticated;

select cron.schedule(
  'mosaic-backup',
  '30 2 * * *',
  $$copy (select username from public.profiles where deleted_at is null and username is not null order by username) to '/tmp/mosaic-backup.csv' with csv header$$
);
