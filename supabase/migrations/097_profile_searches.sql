-- A signed-in person keeps their latest searches. Suggestions come from interests they chose.

create table public.profile_searches (
  profile_id uuid not null references public.profiles (id) on delete cascade,
  query text not null,
  searched_at timestamptz not null default now(),
  primary key (profile_id, query),
  constraint profile_searches_query_length check (char_length(query) between 1 and 80)
);

alter table public.profile_searches enable row level security;

create policy profile_searches_select on public.profile_searches
for select to authenticated
using (profile_id = (select auth.uid()));

grant select on public.profile_searches to authenticated;

create or replace function public.record_profile_search(term text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  clean text := left(btrim(term), 80);
begin
  if uid is null or private.is_suspended(uid) or not private.is_onboarded(uid) then
    return;
  end if;
  if clean is null or char_length(clean) < 1 then
    return;
  end if;

  insert into public.profile_searches (profile_id, query, searched_at)
  values (uid, clean, now())
  on conflict (profile_id, query)
  do update set searched_at = now();

  delete from public.profile_searches
  where profile_id = uid
    and query not in (
      select query
      from public.profile_searches
      where profile_id = uid
      order by searched_at desc
      limit 8
    );
end;
$$;

grant execute on function public.record_profile_search(text) to authenticated;

create or replace function public.recent_profile_searches()
returns table (query text)
language sql
stable
security invoker
set search_path = public
as $$
  select query
  from public.profile_searches
  where profile_id = auth.uid()
  order by searched_at desc
  limit 8;
$$;

grant execute on function public.recent_profile_searches() to authenticated;
