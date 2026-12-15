-- Another person can endorse a skill that is already on the profile.
-- A person cannot endorse themselves.

create table public.skill_endorsements (
  profile_id uuid not null references public.profiles (id) on delete cascade,
  skill_id uuid not null references public.skills (id) on delete cascade,
  endorser_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (profile_id, skill_id, endorser_id),
  constraint skill_endorsements_not_self check (profile_id <> endorser_id)
);

alter table public.skill_endorsements enable row level security;

create policy skill_endorsements_select on public.skill_endorsements
for select to anon, authenticated
using (
  exists (
    select 1
    from public.profiles
    where profiles.id = profile_id
      and profiles.deleted_at is null
      and (profiles.visibility = 'public' or profiles.id = (select auth.uid()))
  )
);

grant select on public.skill_endorsements to anon, authenticated;

create or replace function public.toggle_skill_endorsement(target uuid, skill uuid)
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
  if uid = target then
    raise exception 'You cannot endorse yourself';
  end if;
  if not exists (
    select 1
    from public.profile_skills
    where profile_id = target
      and skill_id = skill
  ) then
    raise exception 'That skill is not on the profile';
  end if;

  if exists (
    select 1
    from public.skill_endorsements
    where profile_id = target
      and skill_id = skill
      and endorser_id = uid
  ) then
    delete from public.skill_endorsements
    where profile_id = target
      and skill_id = skill
      and endorser_id = uid;
  else
    insert into public.skill_endorsements (profile_id, skill_id, endorser_id)
    values (target, skill, uid);
  end if;
end;
$$;

grant execute on function public.toggle_skill_endorsement(uuid, uuid) to authenticated;
