-- A trusted writer can mark an achievement post as verified.
-- The builder who wrote it cannot.

create table public.achievement_checks (
  post_id uuid primary key references public.posts (id) on delete cascade,
  verified_at timestamptz not null default now()
);

alter table public.achievement_checks enable row level security;

create policy achievement_checks_select on public.achievement_checks
for select to anon, authenticated
using (
  exists (
    select 1
    from public.posts
    where posts.id = post_id
      and posts.type = 'achievement'
      and posts.removed_at is null
      and posts.visibility = 'public'
  )
);

grant select on public.achievement_checks to anon, authenticated;

create or replace function private.guard_achievement_check()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if not private.is_trusted_writer() then
    raise exception 'Only a trusted writer can verify an achievement';
  end if;
  if not exists (
    select 1
    from public.posts
    where id = new.post_id
      and type = 'achievement'
      and removed_at is null
  ) then
    raise exception 'Only an achievement can be verified';
  end if;
  return new;
end;
$$;

create trigger achievement_checks_bi_guard
before insert on public.achievement_checks
for each row
execute function private.guard_achievement_check();

create or replace function public.verified_achievements(ids uuid[])
returns setof uuid
language sql
stable
security invoker
set search_path = public
as $$
  select post_id
  from public.achievement_checks
  where post_id = any(ids);
$$;

grant execute on function public.verified_achievements(uuid[]) to anon, authenticated;
