-- A community can be public, private, or restricted.
-- Private uses the existing visibility flag so outsiders cannot read it.

alter table public.communities
  add column membership text not null default 'public';

alter table public.communities
  add constraint communities_membership
  check (membership in ('public', 'private', 'restricted'));
