-- The author can say a post was written with AI. The label stays as they set it.

alter table public.posts
  add column ai_assisted boolean not null default false;

create or replace function private.guard_post_columns()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if private.is_trusted_writer() then
    return new;
  end if;

  if tg_op = 'INSERT' then
    if new.is_demo or new.removed_at is not null then
      raise exception 'is_demo and removed_at are not client fields';
    end if;
    return new;
  end if;

  if new.id is distinct from old.id
    or new.author_id is distinct from old.author_id
    or new.type is distinct from old.type
    or new.project_id is distinct from old.project_id
    or new.build_log_id is distinct from old.build_log_id
    or new.opportunity_id is distinct from old.opportunity_id
    or new.is_demo is distinct from old.is_demo
    or new.created_at is distinct from old.created_at
    or new.ai_assisted is distinct from old.ai_assisted then
    raise exception 'This post field cannot be changed';
  end if;

  if new.removed_at is distinct from old.removed_at
    and not private.is_staff(auth.uid()) then
    raise exception 'Only staff can remove a post';
  end if;

  if private.is_staff(auth.uid())
    and auth.uid() is distinct from old.author_id
    and (
      new.title is distinct from old.title
      or new.content is distinct from old.content
      or new.media_urls is distinct from old.media_urls
      or new.visibility is distinct from old.visibility
      or new.ai_assisted is distinct from old.ai_assisted
    ) then
    raise exception 'Staff can only change removed_at on a post';
  end if;

  return new;
end;
$$;
