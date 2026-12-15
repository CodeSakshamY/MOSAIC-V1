-- A close spelling can still find a public project.

create or replace function public.similar_projects(term text)
returns table (id uuid, name text, slug text, category text)
language sql
stable
security invoker
set search_path = public
as $$
  select item.id, item.name, item.slug, item.category
  from public.projects as item
  where item.visibility = 'public'
    and item.removed_at is null
    and char_length(btrim(coalesce(term, ''))) >= 3
    and similarity(item.name, left(btrim(term), 80)) > 0.34
  order by similarity(item.name, left(btrim(term), 80)) desc, item.name
  limit 8;
$$;

grant execute on function public.similar_projects(text) to anon, authenticated;
