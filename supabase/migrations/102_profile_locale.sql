-- The account language is English or Hindi. It changes the page language and dates.
-- The rest of the interface stays in English.

alter table public.profiles
  add column locale text not null default 'en';

alter table public.profiles
  add constraint profiles_locale check (locale in ('en', 'hi'));

create or replace function public.save_locale(choice text)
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
  if choice not in ('en', 'hi') then
    raise exception 'Choose English or Hindi';
  end if;
  perform set_config('app.system_write', 'true', true);
  update public.profiles set locale = choice where id = uid;
  perform set_config('app.system_write', 'false', true);
end;
$$;

grant execute on function public.save_locale(text) to authenticated;
