-- A community can keep up to eight short tags.

alter table public.communities
  add column tags text[] not null default '{}';

alter table public.communities
  add constraint communities_tags
  check (
    cardinality(tags) <= 8
    and tags::text !~ '[^a-z0-9,{} "]'
  );
