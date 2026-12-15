-- The post author can mark someone else's comment helpful.
-- The commenter cannot set that mark.

alter table public.comments
  add column helpful_at timestamptz;

create or replace function private.guard_comment_columns()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if private.is_trusted_writer() then
    return new;
  end if;

  if tg_op = 'INSERT' then
    if new.removed_at is not null or new.helpful_at is not null then
      raise exception 'removed_at and helpful_at are not client fields';
    end if;
    return new;
  end if;

  if new.id is distinct from old.id
    or new.post_id is distinct from old.post_id
    or new.author_id is distinct from old.author_id
    or new.parent_comment_id is distinct from old.parent_comment_id
    or new.created_at is distinct from old.created_at
    or new.helpful_at is distinct from old.helpful_at then
    raise exception 'This comment field cannot be changed';
  end if;

  if new.removed_at is distinct from old.removed_at
    and not private.is_staff(auth.uid()) then
    raise exception 'Only staff can remove a comment';
  end if;

  if private.is_staff(auth.uid())
    and auth.uid() is distinct from old.author_id
    and new.content is distinct from old.content then
    raise exception 'Staff can only change removed_at on a comment';
  end if;

  return new;
end;
$$;

create or replace function public.mark_comment_helpful(target uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  item public.comments%rowtype;
  author uuid;
begin
  if uid is null or private.is_suspended(uid) then
    raise exception 'Not allowed';
  end if;

  select * into item from public.comments where id = target and removed_at is null;
  if item.id is null then
    raise exception 'Comment was not found';
  end if;
  if item.author_id = uid then
    raise exception 'You cannot mark your own comment';
  end if;

  select posts.author_id into author from public.posts where posts.id = item.post_id and posts.removed_at is null;
  if author is distinct from uid then
    raise exception 'Only the post author can mark a comment helpful';
  end if;
  if item.helpful_at is not null then
    return;
  end if;

  perform set_config('app.system_write', 'true', true);
  update public.comments set helpful_at = now() where id = target;
  perform set_config('app.system_write', 'false', true);
end;
$$;

grant execute on function public.mark_comment_helpful(uuid) to authenticated;
