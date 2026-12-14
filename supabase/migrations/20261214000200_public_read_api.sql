-- Read-only APIs used for public discovery.
-- These functions deliberately filter with app_private.post_is_public(id)
-- even for staff/author sessions, so a public listing never exposes a pending
-- sensitive experiment or a hidden post just because the caller can read it.
-- They are SECURITY INVOKER; RLS remains an additional layer.

create or replace function public.public_post_cards(
  p_kind public.post_kind default null,
  p_category public.research_category default null,
  p_stage public.experiment_stage default null,
  p_tag text default null,
  p_author_username text default null,
  p_featured boolean default null,
  p_sort text default 'recent',
  p_limit integer default 9,
  p_offset integer default 0
)
returns table (
  id uuid,
  slug text,
  kind public.post_kind,
  title text,
  language public.content_language,
  published_at timestamptz,
  upvote_count integer,
  downvote_count integer,
  comment_count integer,
  is_demo boolean,
  is_featured boolean,
  author jsonb,
  tags jsonb,
  article jsonb,
  experiment jsonb,
  total_count bigint
)
language sql
stable
security invoker
set search_path = ''
as $$
with filtered as (
  select
    p.id,
    p.slug,
    p.kind,
    p.title,
    p.language,
    p.published_at,
    p.upvote_count,
    p.downvote_count,
    p.comment_count,
    p.is_demo,
    p.is_featured,
    jsonb_build_object(
      'id', pr.id,
      'username', pr.username,
      'display_name', pr.display_name,
      'avatar_url', pr.avatar_url,
      'deleted_at', pr.deleted_at
    ) as author,
    coalesce(
      (
        select jsonb_agg(
          jsonb_build_object('slug', t.slug, 'name', t.name)
          order by t.name
        )
        from public.post_tags pt
        join public.tags t on t.id = pt.tag_id
        where pt.post_id = p.id
      ),
      '[]'::jsonb
    ) as tags,
    case
      when a.post_id is not null then jsonb_build_object(
        'subtitle', a.subtitle,
        'reading_minutes', a.reading_minutes,
        'cover_image_url', a.cover_image_url
      )
      else null
    end as article,
    case
      when e.post_id is not null then jsonb_build_object(
        'summary', e.summary,
        'category', e.category,
        'stage', e.stage,
        'sensitive', e.sensitive
      )
      else null
    end as experiment
  from public.posts p
  join public.profiles pr on pr.id = p.author_id
  left join public.articles a on a.post_id = p.id
  left join public.experiments e on e.post_id = p.id
  where p.kind in ('article', 'experiment')
    and app_private.post_is_public(p.id)
    and (p_kind is null or p.kind = p_kind)
    and (p_category is null or (p.kind = 'experiment' and e.category = p_category))
    and (p_stage is null or (p.kind = 'experiment' and e.stage = p_stage))
    and (
      p_tag is null
      or exists (
        select 1
        from public.post_tags pt
        join public.tags t on t.id = pt.tag_id
        where pt.post_id = p.id and t.slug = p_tag
      )
    )
    and (p_author_username is null or pr.username = p_author_username)
    and (p_featured is null or p.is_featured = p_featured)
)
select
  f.id,
  f.slug,
  f.kind,
  f.title,
  f.language,
  f.published_at,
  f.upvote_count,
  f.downvote_count,
  f.comment_count,
  f.is_demo,
  f.is_featured,
  f.author,
  f.tags,
  f.article,
  f.experiment,
  count(*) over() as total_count
from filtered f
order by
  case when p_sort = 'popular' then f.upvote_count end desc nulls last,
  case when p_sort = 'discussed' then f.comment_count end desc nulls last,
  f.published_at desc nulls last,
  f.id
limit least(greatest(coalesce(p_limit, 9), 1), 50)
offset greatest(coalesce(p_offset, 0), 0);
$$;

create or replace function public.public_site_stats()
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select jsonb_build_object(
    'articles', (
      select count(*)
      from public.posts p
      where p.kind = 'article' and app_private.post_is_public(p.id)
    ),
    'experiments', (
      select count(*)
      from public.posts p
      where p.kind = 'experiment' and app_private.post_is_public(p.id)
    ),
    'people', (
      select count(*)
      from public.profiles p
      where p.deleted_at is null
    )
  );
$$;

create or replace function public.public_community_members(
  p_limit integer default 4
)
returns table (
  id uuid,
  username text,
  display_name text,
  avatar_url text,
  bio text,
  affiliation text,
  research_interests text[],
  contributions bigint
)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    pr.id,
    pr.username,
    pr.display_name,
    pr.avatar_url,
    pr.bio,
    pr.affiliation,
    pr.research_interests,
    (
      select count(*)
      from public.posts p
      where p.author_id = pr.id and app_private.post_is_public(p.id)
    ) as contributions
  from public.profiles pr
  where pr.deleted_at is null
  order by contributions desc, pr.display_name asc
  limit least(greatest(coalesce(p_limit, 4), 1), 12);
$$;

create or replace function public.public_category_counts()
returns table (
  category public.research_category,
  total bigint
)
language sql
stable
security invoker
set search_path = ''
as $$
  select e.category, count(*) as total
  from public.experiments e
  join public.posts p on p.id = e.post_id
  where app_private.post_is_public(p.id)
  group by e.category;
$$;

create or replace function public.public_researcher_stats(p_username text)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select jsonb_build_object(
    'articles', (
      select count(*)
      from public.posts p
      join public.profiles pr on pr.id = p.author_id
      where pr.username = p_username
        and p.kind = 'article'
        and app_private.post_is_public(p.id)
    ),
    'experiments', (
      select count(*)
      from public.posts p
      join public.profiles pr on pr.id = p.author_id
      where pr.username = p_username
        and p.kind = 'experiment'
        and app_private.post_is_public(p.id)
    ),
    'comments', (
      select count(*)
      from public.comments c
      join public.profiles pr on pr.id = c.author_id
      where pr.username = p_username
        and c.status = 'visible'
        and c.deleted_at is null
        and app_private.post_is_public(c.post_id)
    ),
    'upvotes', coalesce((
      select sum(p.upvote_count)
      from public.posts p
      join public.profiles pr on pr.id = p.author_id
      where pr.username = p_username
        and app_private.post_is_public(p.id)
    ), 0)
  );
$$;

-- Allocate a globally unique, SEO-friendly slug (checks hidden drafts too).
-- Executed only by authenticated server actions; the result is a slug, not
-- sensitive data.
create or replace function public.generate_post_slug(
  p_kind public.post_kind,
  p_title text,
  p_exclude uuid default null
)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_base text;
  v_candidate text;
  v_i integer := 1;
begin
  v_base := lower(btrim(regexp_replace(
    extensions.unaccent(coalesce(p_title, '')),
    '[^A-Za-z0-9]+', '-', 'g'
  ), '-'));
  v_base := left(v_base, 70);
  if v_base is null or v_base = '' then
    v_base := 'publicacao';
  end if;

  v_candidate := v_base;
  while exists (
    select 1
    from public.posts p
    where p.kind = p_kind
      and p.slug = v_candidate
      and (p_exclude is null or p.id <> p_exclude)
  ) loop
    v_i := v_i + 1;
    v_candidate := left(v_base, 70) || '-' || v_i::text;
    if v_i > 500 then
      v_candidate := left(v_base, 60) || '-' || substr(md5(random()::text), 1, 8);
      exit;
    end if;
  end loop;

  return v_candidate;
end;
$$;

revoke all on function public.generate_post_slug(public.post_kind, text, uuid) from public, anon;
grant execute on function public.generate_post_slug(public.post_kind, text, uuid) to authenticated;

grant execute on function public.public_post_cards(
  public.post_kind, public.research_category, public.experiment_stage,
  text, text, boolean, text, integer, integer
) to anon, authenticated;

grant execute on function public.public_site_stats() to anon, authenticated;
grant execute on function public.public_community_members(integer) to anon, authenticated;
grant execute on function public.public_category_counts() to anon, authenticated;
grant execute on function public.public_researcher_stats(text) to anon, authenticated;
