-- An authenticator is optional. Backup codes can turn it off so a lost phone does not lock the account.

alter table public.profiles
  add column mfa_enabled boolean not null default false;

create table public.mfa_recovery_codes (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles (id) on delete cascade,
  code_hash text not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);

alter table public.mfa_recovery_codes enable row level security;

create or replace function public.current_mfa_enabled()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((select mfa_enabled from public.profiles where id = auth.uid()), false);
$$;

create or replace function public.set_mfa_enabled(enabled boolean)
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
  if enabled and not exists (
    select 1 from auth.mfa_factors
    where user_id = uid and status = 'verified' and factor_type = 'totp'
  ) then
    raise exception 'Verify an authenticator first';
  end if;
  perform set_config('app.system_write', 'true', true);
  update public.profiles set mfa_enabled = enabled where id = uid;
end;
$$;

create or replace function public.store_recovery_codes(hashes text[])
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null or cardinality(hashes) <> 8 then
    raise exception 'Not allowed';
  end if;
  delete from public.mfa_recovery_codes where profile_id = uid;
  insert into public.mfa_recovery_codes (profile_id, code_hash)
  select uid, hash from unnest(hashes) as hash;
end;
$$;

create or replace function public.consume_recovery_code(code_hash text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  found uuid;
begin
  if uid is null or char_length(btrim(code_hash)) < 16 then
    return false;
  end if;
  update public.mfa_recovery_codes
  set used_at = now()
  where id = (
    select id from public.mfa_recovery_codes
    where profile_id = uid and used_at is null and mfa_recovery_codes.code_hash = consume_recovery_code.code_hash
    limit 1
  )
  returning id into found;
  return found is not null;
end;
$$;

revoke all on function public.current_mfa_enabled() from public, anon;
revoke all on function public.set_mfa_enabled(boolean) from public, anon;
revoke all on function public.store_recovery_codes(text[]) from public, anon;
revoke all on function public.consume_recovery_code(text) from public, anon;
grant execute on function public.current_mfa_enabled() to authenticated;
grant execute on function public.set_mfa_enabled(boolean) to authenticated;
grant execute on function public.store_recovery_codes(text[]) to authenticated;
grant execute on function public.consume_recovery_code(text) to authenticated;
