-- Authorization helpers, triggers, RLS policies, and the RPCs used by the app.
-- Security model:
--   * Every table has RLS enabled. Anonymous/authenticated grants are explicit
--     and narrow; users can only write columns that are safe for them to write.
--   * Roles live in user_roles, never on profiles, and are changed only through
--     the admin_set_role RPC. The profile UPDATE grant excludes role-like fields.
--   * Denormalized counters, revision/version tables, featured flags, moderation
--     state and sensitive approval state cannot be written directly by authors.
--   * Helper functions used in RLS policies live in app_private, which is not
--     exposed through PostgREST.

grant usage on schema app_private to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Identity helpers
-- ---------------------------------------------------------------------------

create or replace function app_private.current_profile_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select p.id
  from public.profiles p
  where p.user_id = auth.uid()
    and p.deleted_at is null
  limit 1;
$$;

create or replace function app_private.is_staff()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.user_roles ur
    join public.profiles p on p.id = ur.profile_id
    where p.user_id = auth.uid()
      and p.deleted_at is null
      and ur.role in ('moderator', 'admin')
  );
$$;

create or replace function app_private.is_moderator()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.user_roles ur
    join public.profiles p on p.id = ur.profile_id
    where p.user_id = auth.uid()
      and p.deleted_at is null
      and ur.role in ('moderator', 'admin')
  );
$$;

create or replace function app_private.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.user_roles ur
    join public.profiles p on p.id = ur.profile_id
    where p.user_id = auth.uid()
      and p.deleted_at is null
      and ur.role = 'admin'
  );
$$;

create or replace function app_private.is_post_author(p_post_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.posts p
    where p.id = p_post_id
      and p.author_id = app_private.current_profile_id()
      and p.deleted_at is null
  );
$$;

create or replace function app_private.is_post_author_of_kind(p_post_id uuid, p_kind public.post_kind)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.posts p
    where p.id = p_post_id
      and p.kind = p_kind
      and p.author_id = app_private.current_profile_id()
      and p.deleted_at is null
  );
$$;

create or replace function app_private.post_is_public(p_post_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.posts p
    left join public.articles a on a.post_id = p.id
    left join public.experiments e on e.post_id = p.id
    where p.id = p_post_id
      and p.status = 'published'
      and p.moderation_status = 'visible'
      and p.deleted_at is null
      and (
        (p.kind = 'article' and a.post_id is not null)
        or (
          p.kind = 'experiment'
          and e.post_id is not null
          and (not e.sensitive or e.sensitive_approved_at is not null)
        )
        or p.kind = 'discussion'
      )
  );
$$;

create or replace function app_private.can_read_post(p_post_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    app_private.is_staff()
    or app_private.post_is_public(p_post_id)
    or exists (
      select 1
      from public.posts p
      where p.id = p_post_id
        and p.deleted_at is null
        and p.author_id = app_private.current_profile_id()
    );
$$;

create or replace function app_private.can_vote(p_post_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    app_private.current_profile_id() is not null
    and app_private.post_is_public(p_post_id)
    and exists (
      select 1
      from public.posts p
      where p.id = p_post_id
        and p.kind in ('article', 'experiment')
        and p.author_id <> app_private.current_profile_id()
    );
$$;

create or replace function app_private.can_comment(p_post_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    app_private.current_profile_id() is not null
    and app_private.post_is_public(p_post_id);
$$;

-- RLS policies execute these as the requesting role, so grant execute explicitly.
grant execute on function app_private.current_profile_id() to anon, authenticated;
grant execute on function app_private.is_staff() to anon, authenticated;
grant execute on function app_private.is_moderator() to anon, authenticated;
grant execute on function app_private.is_admin() to anon, authenticated;
grant execute on function app_private.is_post_author(uuid) to anon, authenticated;
grant execute on function app_private.is_post_author_of_kind(uuid, public.post_kind) to anon, authenticated;
grant execute on function app_private.post_is_public(uuid) to anon, authenticated;
grant execute on function app_private.can_read_post(uuid) to anon, authenticated;
grant execute on function app_private.can_vote(uuid) to anon, authenticated;
grant execute on function app_private.can_comment(uuid) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Auth hooks
-- ---------------------------------------------------------------------------

create or replace function app_private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_username text;
  v_base text;
  v_display text;
  v_avatar text;
  v_i integer := 0;
begin
  v_display := nullif(btrim(coalesce(
    new.raw_user_meta_data ->> 'display_name',
    new.raw_user_meta_data ->> 'full_name',
    new.raw_user_meta_data ->> 'name',
    ''
  )), '');
  if v_display is null then
    v_display := coalesce(nullif(split_part(coalesce(new.email, ''), '@', 1), ''), 'Pessoa pesquisadora');
  end if;
  v_display := left(regexp_replace(v_display, '\s+', ' ', 'g'), 80);
  if char_length(v_display) < 2 then
    v_display := 'Pessoa pesquisadora';
  end if;

  v_username := lower(btrim(coalesce(
    new.raw_user_meta_data ->> 'username',
    new.raw_user_meta_data ->> 'user_name',
    new.raw_user_meta_data ->> 'preferred_username',
    ''
  )));
  if v_username !~ '^[a-z0-9_]{3,30}$'
     or exists (select 1 from public.profiles p where p.username = v_username) then
    v_base := lower(regexp_replace(split_part(coalesce(new.email, ''), '@', 1), '[^a-zA-Z0-9_]', '', 'g'));
    if v_base is null or char_length(v_base) < 3 then
      v_base := 'member';
    end if;
    v_base := left(v_base, 24);
    v_username := v_base;
    while exists (select 1 from public.profiles p where p.username = v_username) loop
      v_i := v_i + 1;
      v_username := left(v_base, 24) || '_' || substr(md5(random()::text || v_i::text), 1, 4);
      if v_i > 50 then
        raise exception 'could not allocate a unique username';
      end if;
    end loop;
  end if;

  v_avatar := nullif(btrim(coalesce(new.raw_user_meta_data ->> 'avatar_url', '')), '');
  if v_avatar is not null and v_avatar !~* '^https?://' then
    v_avatar := null;
  end if;

  insert into public.profiles (user_id, username, display_name, avatar_url)
  values (new.id, v_username, v_display, left(v_avatar, 500));

  insert into public.user_roles (profile_id, role)
  select p.id, 'member'::public.app_role
  from public.profiles p
  where p.user_id = new.id
  on conflict (profile_id) do nothing;

  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function app_private.handle_new_user();

-- Runs before the auth row is deleted, while profiles.user_id still points at it.
-- Research records keep the profile id (lineage/anonymized authorship), but every
-- personal field is removed.
create or replace function app_private.anonymize_deleted_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.profiles
  set
    deleted_at = coalesce(deleted_at, now()),
    username = 'deleted_' || substr(replace(old.id::text, '-', ''), 1, 16),
    display_name = 'Conta removida',
    avatar_url = null,
    bio = null,
    location = null,
    affiliation = null,
    research_interests = '{}'::text[],
    github_url = null,
    website_url = null,
    linkedin_url = null
  where user_id = old.id;

  return old;
end;
$$;

create trigger on_auth_user_deleting
  before delete on auth.users
  for each row execute function app_private.anonymize_deleted_user();

-- ---------------------------------------------------------------------------
-- General updated_at triggers
-- ---------------------------------------------------------------------------

create trigger user_roles_set_updated_at
  before update on public.user_roles
  for each row execute function app_private.set_updated_at();

create trigger posts_set_updated_at
  before update on public.posts
  for each row execute function app_private.set_updated_at();

create trigger articles_set_updated_at
  before update on public.articles
  for each row execute function app_private.set_updated_at();

create trigger experiments_set_updated_at
  before update on public.experiments
  for each row execute function app_private.set_updated_at();

create trigger experiment_repositories_set_updated_at
  before update on public.experiment_repositories
  for each row execute function app_private.set_updated_at();

create trigger votes_set_updated_at
  before update on public.votes
  for each row execute function app_private.set_updated_at();

create trigger comments_set_updated_at
  before update on public.comments
  for each row execute function app_private.set_updated_at();

create trigger reports_set_updated_at
  before update on public.reports
  for each row execute function app_private.set_updated_at();

-- ---------------------------------------------------------------------------
-- Immutable article revisions and experiment versions
-- ---------------------------------------------------------------------------

create or replace function app_private.record_article_revision(p_post_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_title text;
  v_subtitle text;
  v_content text;
  v_author uuid;
  v_hash text;
  v_last_hash text;
  v_next_number integer;
begin
  select p.title, p.author_id, a.subtitle, a.content_markdown
  into v_title, v_author, v_subtitle, v_content
  from public.posts p
  join public.articles a on a.post_id = p.id
  where p.id = p_post_id;

  if not found then
    return;
  end if;

  v_hash := md5(jsonb_build_object(
    'title', v_title,
    'subtitle', v_subtitle,
    'content_markdown', v_content
  )::text);

  perform pg_advisory_xact_lock(hashtextextended('article_revision:' || p_post_id::text, 0));

  select r.content_hash
  into v_last_hash
  from public.article_revisions r
  where r.post_id = p_post_id
  order by r.revision_number desc
  limit 1;

  if v_last_hash is not distinct from v_hash then
    return;
  end if;

  select coalesce(max(r.revision_number), 0) + 1
  into v_next_number
  from public.article_revisions r
  where r.post_id = p_post_id;

  insert into public.article_revisions (
    post_id, revision_number, title, subtitle, content_markdown, content_hash, created_by
  )
  values (
    p_post_id, v_next_number, v_title, v_subtitle, v_content, v_hash,
    coalesce(app_private.current_profile_id(), v_author)
  );
end;
$$;

create or replace function app_private.record_experiment_version(p_experiment_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_post public.posts%rowtype;
  v_experiment public.experiments%rowtype;
  v_repo jsonb;
  v_content jsonb;
  v_hash text;
  v_last_hash text;
  v_next_number integer;
begin
  select * into v_post
  from public.posts p
  where p.id = p_experiment_id;

  if not found or v_post.status <> 'published' or v_post.deleted_at is not null then
    return;
  end if;

  select * into v_experiment
  from public.experiments e
  where e.post_id = p_experiment_id;

  if not found then
    return;
  end if;

  select jsonb_build_object(
    'url', r.url,
    'owner', r.owner,
    'repo_name', r.repo_name,
    'branch', r.branch,
    'commit_hash', r.commit_hash,
    'installation_markdown', r.installation_markdown
  )
  into v_repo
  from public.experiment_repositories r
  where r.experiment_id = p_experiment_id;

  v_content := jsonb_build_object(
    'title', v_post.title,
    'language', v_post.language,
    'summary', v_experiment.summary,
    'research_question', v_experiment.research_question,
    'hypothesis', v_experiment.hypothesis,
    'category', v_experiment.category,
    'stage', v_experiment.stage,
    'methodology', v_experiment.methodology,
    'models', v_experiment.models,
    'datasets', v_experiment.datasets,
    'metrics', v_experiment.metrics,
    'results', v_experiment.results,
    'conclusions', v_experiment.conclusions,
    'limitations', v_experiment.limitations,
    'future_directions', v_experiment.future_directions,
    'contributors', v_experiment.contributors,
    'license', v_experiment.license,
    'sensitive', v_experiment.sensitive,
    'repo', v_repo
  );

  v_hash := md5(v_content::text);

  perform pg_advisory_xact_lock(hashtextextended('experiment_version:' || p_experiment_id::text, 0));

  select ev.content_hash
  into v_last_hash
  from public.experiment_versions ev
  where ev.experiment_id = p_experiment_id
  order by ev.version_number desc
  limit 1;

  if v_last_hash is not distinct from v_hash then
    return;
  end if;

  select coalesce(max(ev.version_number), 0) + 1
  into v_next_number
  from public.experiment_versions ev
  where ev.experiment_id = p_experiment_id;

  insert into public.experiment_versions (
    experiment_id, version_number, content, content_hash, created_by
  )
  values (
    p_experiment_id, v_next_number, v_content, v_hash,
    coalesce(app_private.current_profile_id(), v_post.author_id)
  );
end;
$$;

create or replace function app_private.record_article_revision_trigger()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform app_private.record_article_revision(new.post_id);
  return new;
end;
$$;

create trigger articles_record_revision
  after insert or update on public.articles
  for each row execute function app_private.record_article_revision_trigger();

create or replace function app_private.record_experiment_version_trigger()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform app_private.record_experiment_version(new.post_id);
  return new;
end;
$$;

create trigger experiments_record_version
  after insert or update on public.experiments
  for each row execute function app_private.record_experiment_version_trigger();

create or replace function app_private.record_version_on_publish_trigger()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.kind = 'experiment' then
    perform app_private.record_experiment_version(new.id);
  elsif new.kind = 'article' then
    perform app_private.record_article_revision(new.id);
  end if;
  return new;
end;
$$;

create trigger posts_record_version_on_publish
  after update of status on public.posts
  for each row
  when (old.status is distinct from new.status and new.status = 'published')
  execute function app_private.record_version_on_publish_trigger();

-- Published experiments need a fixed commit when they carry a repository.
create or replace function app_private.require_repo_commit_on_publish()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.kind = 'experiment'
     and new.status = 'published'
     and (tg_op = 'INSERT' or old.status is distinct from 'published') then
    if exists (
      select 1
      from public.experiment_repositories r
      where r.experiment_id = new.id
        and (r.commit_hash is null or r.commit_hash = '')
    ) then
      raise exception 'a repository commit hash is required before publishing an experiment'
        using errcode = '23514';
    end if;
  end if;
  return new;
end;
$$;

create trigger posts_require_repo_commit
  before insert or update of status on public.posts
  for each row execute function app_private.require_repo_commit_on_publish();

create or replace function app_private.require_repo_commit_on_repository()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (new.commit_hash is null or new.commit_hash = '')
     and exists (
       select 1
       from public.posts p
       where p.id = new.experiment_id
         and p.status = 'published'
     ) then
    raise exception 'a repository commit hash is required for a published experiment'
      using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger experiment_repositories_require_commit
  before insert or update of commit_hash, url, branch on public.experiment_repositories
  for each row execute function app_private.require_repo_commit_on_repository();

create or replace function app_private.experiment_repository_version_trigger()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_experiment_id uuid;
begin
  v_experiment_id := case when tg_op = 'DELETE' then old.experiment_id else new.experiment_id end;

  if tg_op = 'INSERT' or tg_op = 'DELETE' then
    update public.experiments
    set sensitive_approved_at = null, sensitive_approved_by = null
    where post_id = v_experiment_id and sensitive;

    perform app_private.record_experiment_version(v_experiment_id);
  elsif old.url is distinct from new.url
     or old.branch is distinct from new.branch
     or old.commit_hash is distinct from new.commit_hash
     or old.installation_markdown is distinct from new.installation_markdown then
    update public.experiments
    set sensitive_approved_at = null, sensitive_approved_by = null
    where post_id = v_experiment_id and sensitive;

    perform app_private.record_experiment_version(v_experiment_id);
  end if;

  return null;
end;
$$;

create trigger experiment_repositories_record_version
  after insert or update or delete on public.experiment_repositories
  for each row execute function app_private.experiment_repository_version_trigger();

-- Editing a sensitive experiment invalidates any previous moderator approval.
-- The approval RPC updates only the approval columns, so that update is not
-- treated as a content change.
create or replace function app_private.reset_sensitive_approval()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.sensitive and (
    old.sensitive is distinct from new.sensitive
    or old.summary is distinct from new.summary
    or old.research_question is distinct from new.research_question
    or old.hypothesis is distinct from new.hypothesis
    or old.category is distinct from new.category
    or old.stage is distinct from new.stage
    or old.methodology is distinct from new.methodology
    or old.models is distinct from new.models
    or old.datasets is distinct from new.datasets
    or old.metrics is distinct from new.metrics
    or old.results is distinct from new.results
    or old.conclusions is distinct from new.conclusions
    or old.limitations is distinct from new.limitations
    or old.future_directions is distinct from new.future_directions
    or old.contributors is distinct from new.contributors
    or old.license is distinct from new.license
  ) then
    new.sensitive_approved_at := null;
    new.sensitive_approved_by := null;
  end if;
  return new;
end;
$$;

create trigger experiments_reset_sensitive_approval
  before update on public.experiments
  for each row execute function app_private.reset_sensitive_approval();

-- ---------------------------------------------------------------------------
-- Publication timestamp
-- ---------------------------------------------------------------------------

create or replace function app_private.set_post_publication_fields()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status = 'published' and new.published_at is null then
    new.published_at := now();
  end if;
  return new;
end;
$$;

create trigger posts_set_publication_fields
  before insert or update on public.posts
  for each row execute function app_private.set_post_publication_fields();

-- ---------------------------------------------------------------------------
-- Counter triggers
-- ---------------------------------------------------------------------------

create or replace function app_private.sync_post_vote_counts()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_post_id uuid;
  v_up_delta integer := 0;
  v_down_delta integer := 0;
begin
  if tg_op = 'INSERT' then
    v_post_id := new.post_id;
    v_up_delta := case when new.value = 1 then 1 else 0 end;
    v_down_delta := case when new.value = -1 then 1 else 0 end;
  elsif tg_op = 'DELETE' then
    v_post_id := old.post_id;
    v_up_delta := case when old.value = 1 then -1 else 0 end;
    v_down_delta := case when old.value = -1 then -1 else 0 end;
  else
    v_post_id := new.post_id;
    v_up_delta := (case when new.value = 1 then 1 else 0 end)
      - (case when old.value = 1 then 1 else 0 end);
    v_down_delta := (case when new.value = -1 then 1 else 0 end)
      - (case when old.value = -1 then 1 else 0 end);
  end if;

  update public.posts
  set
    upvote_count = greatest(0, upvote_count + v_up_delta),
    downvote_count = greatest(0, downvote_count + v_down_delta)
  where id = v_post_id;

  return null;
end;
$$;

create trigger votes_sync_post_counts
  after insert or update or delete on public.votes
  for each row execute function app_private.sync_post_vote_counts();

create or replace function app_private.comment_is_public(p_status public.comment_status, p_deleted_at timestamptz)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_status = 'visible' and p_deleted_at is null;
$$;

create or replace function app_private.sync_post_comment_count()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_delta integer := 0;
begin
  if tg_op = 'INSERT' then
    if app_private.comment_is_public(new.status, new.deleted_at) then
      v_delta := 1;
    end if;
  elsif tg_op = 'DELETE' then
    if app_private.comment_is_public(old.status, old.deleted_at) then
      v_delta := -1;
    end if;
  else
    v_delta := (case when app_private.comment_is_public(new.status, new.deleted_at) then 1 else 0 end)
      - (case when app_private.comment_is_public(old.status, old.deleted_at) then 1 else 0 end);
  end if;

  if v_delta <> 0 then
    update public.posts
    set comment_count = greatest(0, comment_count + v_delta)
    where id = coalesce(new.post_id, old.post_id);
  end if;

  return null;
end;
$$;

create trigger comments_sync_post_counts
  after insert or update or delete on public.comments
  for each row execute function app_private.sync_post_comment_count();

-- ---------------------------------------------------------------------------
-- Comment threads (one level of replies)
-- ---------------------------------------------------------------------------

create or replace function app_private.set_comment_depth()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_parent_post uuid;
  v_parent_depth smallint;
begin
  if new.parent_id is null then
    new.depth := 0;
    return new;
  end if;

  select c.post_id, c.depth
  into v_parent_post, v_parent_depth
  from public.comments c
  where c.id = new.parent_id;

  if not found then
    raise exception 'parent comment not found' using errcode = '23503';
  end if;

  if v_parent_post <> new.post_id then
    raise exception 'parent comment belongs to another post' using errcode = '23514';
  end if;

  if v_parent_depth >= 1 then
    raise exception 'replies are limited to one level' using errcode = '23514';
  end if;

  new.depth := 1;
  return new;
end;
$$;

create trigger comments_set_depth
  before insert or update on public.comments
  for each row execute function app_private.set_comment_depth();

-- ---------------------------------------------------------------------------
-- Rate limiting (Postgres-backed, works on serverless)
-- ---------------------------------------------------------------------------

create table app_private.rate_limits (
  bucket_key text primary key,
  window_start timestamptz not null,
  hit_count integer not null
);

revoke all on table app_private.rate_limits from anon, authenticated;

create or replace function app_private.consume_rate_limit(
  p_key text,
  p_limit integer,
  p_window_seconds integer
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  insert into app_private.rate_limits as rl (bucket_key, window_start, hit_count)
  values (p_key, now(), 1)
  on conflict (bucket_key) do update
  set
    window_start = case
      when rl.window_start < now() - make_interval(secs => p_window_seconds) then now()
      else rl.window_start
    end,
    hit_count = case
      when rl.window_start < now() - make_interval(secs => p_window_seconds) then 1
      else rl.hit_count + 1
    end
  returning rl.hit_count into v_count;

  if v_count > p_limit then
    raise exception 'rate limit exceeded' using errcode = 'P0001';
  end if;
end;
$$;

create or replace function app_private.enforce_write_rate_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_action text;
  v_limit integer;
  v_window_seconds integer;
begin
  -- Service-role scripts (seeds/maintenance) have no auth.uid().
  if auth.uid() is null then
    return new;
  end if;

  case tg_table_name
    when 'posts' then
      v_action := 'posts'; v_limit := 20; v_window_seconds := 3600;
    when 'comments' then
      v_action := 'comments'; v_limit := 30; v_window_seconds := 600;
    when 'reports' then
      v_action := 'reports'; v_limit := 10; v_window_seconds := 3600;
    when 'votes' then
      v_action := 'votes'; v_limit := 120; v_window_seconds := 3600;
    else
      return new;
  end case;

  perform app_private.consume_rate_limit(
    auth.uid()::text || ':' || v_action,
    v_limit,
    v_window_seconds
  );
  return new;
end;
$$;

create trigger posts_rate_limit
  before insert on public.posts
  for each row execute function app_private.enforce_write_rate_limit();

create trigger comments_rate_limit
  before insert on public.comments
  for each row execute function app_private.enforce_write_rate_limit();

create trigger reports_rate_limit
  before insert on public.reports
  for each row execute function app_private.enforce_write_rate_limit();

create trigger votes_rate_limit
  before insert or update on public.votes
  for each row execute function app_private.enforce_write_rate_limit();

-- ---------------------------------------------------------------------------
-- Tag guard
-- ---------------------------------------------------------------------------

create or replace function app_private.limit_post_tags()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (
    select count(*)
    from public.post_tags pt
    where pt.post_id = new.post_id
  ) >= 8 then
    raise exception 'a post can have at most 8 tags' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger post_tags_limit
  before insert on public.post_tags
  for each row execute function app_private.limit_post_tags();

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.user_roles enable row level security;
alter table public.posts enable row level security;
alter table public.articles enable row level security;
alter table public.article_revisions enable row level security;
alter table public.article_experiments enable row level security;
alter table public.experiments enable row level security;
alter table public.experiment_versions enable row level security;
alter table public.experiment_repositories enable row level security;
alter table public.tags enable row level security;
alter table public.post_tags enable row level security;
alter table public.votes enable row level security;
alter table public.comments enable row level security;
alter table public.reports enable row level security;
alter table public.moderation_actions enable row level security;

-- Profiles: public read, owner-only column-limited update. No direct insert/delete.
create policy profiles_public_read
  on public.profiles for select
  to anon, authenticated
  using (true);

create policy profiles_owner_update
  on public.profiles for update
  to authenticated
  using (user_id = auth.uid() and deleted_at is null)
  with check (user_id = auth.uid() and deleted_at is null);

revoke all on table public.profiles from anon, authenticated;
grant select on table public.profiles to anon, authenticated;
grant update (
  username, display_name, avatar_url, bio, location, affiliation,
  research_interests, github_url, website_url, linkedin_url
) on table public.profiles to authenticated;

-- Roles: readable for staff badges, never user-writable.
create policy user_roles_read
  on public.user_roles for select
  to anon, authenticated
  using (true);

revoke all on table public.user_roles from anon, authenticated;
grant select on table public.user_roles to anon, authenticated;

-- Posts
create policy posts_public_read
  on public.posts for select
  to anon, authenticated
  using (app_private.can_read_post(id));

create policy posts_author_insert
  on public.posts for insert
  to authenticated
  with check (
    author_id = app_private.current_profile_id()
    and kind in ('article', 'experiment')
  );

create policy posts_author_update
  on public.posts for update
  to authenticated
  using (author_id = app_private.current_profile_id() and deleted_at is null)
  with check (author_id = app_private.current_profile_id() and deleted_at is null);

revoke all on table public.posts from anon, authenticated;
grant select on table public.posts to anon, authenticated;
grant insert (kind, author_id, slug, title, language, status) on table public.posts to authenticated;
grant update (title, language, status) on table public.posts to authenticated;

-- Articles
create policy articles_read
  on public.articles for select
  to anon, authenticated
  using (app_private.can_read_post(post_id));

create policy articles_author_insert
  on public.articles for insert
  to authenticated
  with check (app_private.is_post_author_of_kind(post_id, 'article'));

create policy articles_author_update
  on public.articles for update
  to authenticated
  using (app_private.is_post_author_of_kind(post_id, 'article'))
  with check (app_private.is_post_author_of_kind(post_id, 'article'));

revoke all on table public.articles from anon, authenticated;
grant select on table public.articles to anon, authenticated;
grant insert (
  post_id, subtitle, content_markdown, cover_image_url, license, reading_minutes
) on table public.articles to authenticated;
grant update (
  subtitle, content_markdown, cover_image_url, license, reading_minutes
) on table public.articles to authenticated;

-- Article revisions: read through parent visibility, no direct writes.
create policy article_revisions_read
  on public.article_revisions for select
  to anon, authenticated
  using (app_private.can_read_post(post_id));

revoke all on table public.article_revisions from anon, authenticated;
grant select on table public.article_revisions to anon, authenticated;

-- Article -> experiment links
create policy article_experiments_read
  on public.article_experiments for select
  to anon, authenticated
  using (
    app_private.can_read_post(article_id)
    and app_private.can_read_post(experiment_id)
  );

create policy article_experiments_author_insert
  on public.article_experiments for insert
  to authenticated
  with check (
    app_private.is_post_author_of_kind(article_id, 'article')
    and app_private.can_read_post(experiment_id)
  );

create policy article_experiments_author_delete
  on public.article_experiments for delete
  to authenticated
  using (app_private.is_post_author_of_kind(article_id, 'article'));

revoke all on table public.article_experiments from anon, authenticated;
grant select on table public.article_experiments to anon, authenticated;
grant insert (article_id, experiment_id) on table public.article_experiments to authenticated;
grant delete on table public.article_experiments to authenticated;

-- Experiments
create policy experiments_read
  on public.experiments for select
  to anon, authenticated
  using (app_private.can_read_post(post_id));

create policy experiments_author_insert
  on public.experiments for insert
  to authenticated
  with check (app_private.is_post_author_of_kind(post_id, 'experiment'));

create policy experiments_author_update
  on public.experiments for update
  to authenticated
  using (app_private.is_post_author_of_kind(post_id, 'experiment'))
  with check (app_private.is_post_author_of_kind(post_id, 'experiment'));

revoke all on table public.experiments from anon, authenticated;
grant select on table public.experiments to anon, authenticated;
grant insert (
  post_id, summary, research_question, hypothesis, category, stage,
  methodology, models, datasets, metrics, results, conclusions, limitations,
  future_directions, contributors, license, sensitive
) on table public.experiments to authenticated;
grant update (
  summary, research_question, hypothesis, category, stage, methodology,
  models, datasets, metrics, results, conclusions, limitations,
  future_directions, contributors, license, sensitive
) on table public.experiments to authenticated;

-- Experiment versions are immutable and written by trigger only.
create policy experiment_versions_read
  on public.experiment_versions for select
  to anon, authenticated
  using (app_private.can_read_post(experiment_id));

revoke all on table public.experiment_versions from anon, authenticated;
grant select on table public.experiment_versions to anon, authenticated;

-- Repositories
create policy experiment_repositories_read
  on public.experiment_repositories for select
  to anon, authenticated
  using (app_private.can_read_post(experiment_id));

create policy experiment_repositories_author_write
  on public.experiment_repositories for insert
  to authenticated
  with check (app_private.is_post_author_of_kind(experiment_id, 'experiment'));

create policy experiment_repositories_author_update
  on public.experiment_repositories for update
  to authenticated
  using (app_private.is_post_author_of_kind(experiment_id, 'experiment'))
  with check (app_private.is_post_author_of_kind(experiment_id, 'experiment'));

create policy experiment_repositories_author_delete
  on public.experiment_repositories for delete
  to authenticated
  using (app_private.is_post_author_of_kind(experiment_id, 'experiment'));

revoke all on table public.experiment_repositories from anon, authenticated;
grant select on table public.experiment_repositories to anon, authenticated;
grant insert (
  experiment_id, url, owner, repo_name, branch, commit_hash,
  installation_markdown, description, language, stars, license,
  repo_updated_at, fetched_at
) on table public.experiment_repositories to authenticated;
grant update (
  url, owner, repo_name, branch, commit_hash, installation_markdown,
  description, language, stars, license, repo_updated_at, fetched_at
) on table public.experiment_repositories to authenticated;
grant delete on table public.experiment_repositories to authenticated;

-- Tags and post_tags
create policy tags_read
  on public.tags for select
  to anon, authenticated
  using (true);

create policy tags_authenticated_insert
  on public.tags for insert
  to authenticated
  with check (true);

revoke all on table public.tags from anon, authenticated;
grant select on table public.tags to anon, authenticated;
grant insert (slug, name) on table public.tags to authenticated;

create policy post_tags_read
  on public.post_tags for select
  to anon, authenticated
  using (app_private.can_read_post(post_id));

create policy post_tags_author_write
  on public.post_tags for insert
  to authenticated
  with check (app_private.is_post_author(post_id));

create policy post_tags_author_delete
  on public.post_tags for delete
  to authenticated
  using (app_private.is_post_author(post_id));

revoke all on table public.post_tags from anon, authenticated;
grant select on table public.post_tags to anon, authenticated;
grant insert (post_id, tag_id) on table public.post_tags to authenticated;
grant delete on table public.post_tags to authenticated;

-- Votes
create policy votes_read_own_or_staff
  on public.votes for select
  to authenticated
  using (profile_id = app_private.current_profile_id() or app_private.is_staff());

create policy votes_insert_own
  on public.votes for insert
  to authenticated
  with check (
    profile_id = app_private.current_profile_id()
    and app_private.can_vote(post_id)
  );

create policy votes_update_own
  on public.votes for update
  to authenticated
  using (profile_id = app_private.current_profile_id())
  with check (
    profile_id = app_private.current_profile_id()
    and app_private.can_vote(post_id)
  );

create policy votes_delete_own
  on public.votes for delete
  to authenticated
  using (profile_id = app_private.current_profile_id());

revoke all on table public.votes from anon, authenticated;
grant select, delete on table public.votes to authenticated;
grant insert (post_id, profile_id, value) on table public.votes to authenticated;
grant update (value) on table public.votes to authenticated;

-- Comments
create policy comments_read
  on public.comments for select
  to anon, authenticated
  using (
    app_private.is_staff()
    or author_id = app_private.current_profile_id()
    or (
      status = 'visible'
      and deleted_at is null
      and app_private.can_read_post(post_id)
    )
  );

create policy comments_author_insert
  on public.comments for insert
  to authenticated
  with check (
    author_id = app_private.current_profile_id()
    and status = 'visible'
    and deleted_at is null
    and app_private.can_comment(post_id)
  );

create policy comments_author_update
  on public.comments for update
  to authenticated
  using (author_id = app_private.current_profile_id())
  with check (author_id = app_private.current_profile_id());

revoke all on table public.comments from anon, authenticated;
grant select on table public.comments to anon, authenticated;
grant insert (post_id, author_id, parent_id, body) on table public.comments to authenticated;
grant update (body, deleted_at) on table public.comments to authenticated;

-- Reports
create policy reports_read_own_or_staff
  on public.reports for select
  to authenticated
  using (reporter_id = app_private.current_profile_id() or app_private.is_staff());

create policy reports_insert_own
  on public.reports for insert
  to authenticated
  with check (
    reporter_id = app_private.current_profile_id()
    and (
      (post_id is not null and app_private.can_read_post(post_id))
      or (
        comment_id is not null
        and exists (
          select 1
          from public.comments c
          where c.id = comment_id
            and c.deleted_at is null
            and c.status = 'visible'
            and app_private.can_read_post(c.post_id)
        )
      )
    )
  );

revoke all on table public.reports from anon, authenticated;
grant select on table public.reports to authenticated;
grant insert (reporter_id, post_id, comment_id, reason, details) on table public.reports to authenticated;

-- Moderation audit trail: staff read, RPC-only writes.
create policy moderation_actions_staff_read
  on public.moderation_actions for select
  to authenticated
  using (app_private.is_staff());

revoke all on table public.moderation_actions from anon, authenticated;
grant select on table public.moderation_actions to authenticated;

-- ---------------------------------------------------------------------------
-- Admin / moderator RPCs
-- ---------------------------------------------------------------------------

create or replace function public.admin_set_featured(
  p_post_id uuid,
  p_featured boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status public.post_status;
begin
  if not app_private.is_admin() then
    raise exception 'admin role required' using errcode = '42501';
  end if;

  select p.status into v_status from public.posts p where p.id = p_post_id and p.deleted_at is null;
  if not found then
    raise exception 'post not found' using errcode = 'P0002';
  end if;

  if p_featured and v_status <> 'published' then
    raise exception 'only published content can be featured' using errcode = '23514';
  end if;

  update public.posts
  set
    is_featured = p_featured,
    featured_at = case when p_featured then now() else null end,
    featured_by = case when p_featured then app_private.current_profile_id() else null end
  where id = p_post_id;

  insert into public.moderation_actions (moderator_id, target_post_id, action)
  values (
    app_private.current_profile_id(),
    p_post_id,
    case when p_featured then 'feature_post' else 'unfeature_post' end
  );
end;
$$;

create or replace function public.admin_moderate_post(
  p_post_id uuid,
  p_moderation public.post_moderation
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not app_private.is_staff() then
    raise exception 'moderator role required' using errcode = '42501';
  end if;

  update public.posts
  set moderation_status = p_moderation
  where id = p_post_id and deleted_at is null;

  if not found then
    raise exception 'post not found' using errcode = 'P0002';
  end if;

  insert into public.moderation_actions (moderator_id, target_post_id, action)
  values (
    app_private.current_profile_id(),
    p_post_id,
    'moderate_post:' || p_moderation::text
  );
end;
$$;

create or replace function public.admin_moderate_comment(
  p_comment_id uuid,
  p_status public.comment_status
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_post_id uuid;
begin
  if not app_private.is_staff() then
    raise exception 'moderator role required' using errcode = '42501';
  end if;

  update public.comments
  set status = p_status
  where id = p_comment_id
  returning post_id into v_post_id;

  if not found then
    raise exception 'comment not found' using errcode = 'P0002';
  end if;

  insert into public.moderation_actions (moderator_id, target_comment_id, action)
  values (
    app_private.current_profile_id(),
    p_comment_id,
    'moderate_comment:' || p_status::text
  );
end;
$$;

create or replace function public.admin_approve_sensitive(
  p_post_id uuid,
  p_approve boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not app_private.is_staff() then
    raise exception 'moderator role required' using errcode = '42501';
  end if;

  if not exists (
    select 1 from public.experiments e
    where e.post_id = p_post_id and e.sensitive
  ) then
    raise exception 'sensitive experiment not found' using errcode = 'P0002';
  end if;

  update public.experiments
  set
    sensitive_approved_at = case when p_approve then now() else null end,
    sensitive_approved_by = case when p_approve then app_private.current_profile_id() else null end
  where post_id = p_post_id;

  insert into public.moderation_actions (moderator_id, target_post_id, action)
  values (
    app_private.current_profile_id(),
    p_post_id,
    case when p_approve then 'approve_sensitive' else 'revoke_sensitive_approval' end
  );
end;
$$;

create or replace function public.admin_set_role(
  p_profile_id uuid,
  p_role public.app_role
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_current public.app_role;
begin
  if not app_private.is_admin() then
    raise exception 'admin role required' using errcode = '42501';
  end if;

  if not exists (
    select 1 from public.profiles p
    where p.id = p_profile_id and p.deleted_at is null
  ) then
    raise exception 'profile not found' using errcode = 'P0002';
  end if;

  select ur.role into v_current
  from public.user_roles ur
  where ur.profile_id = p_profile_id;
  v_current := coalesce(v_current, 'member');

  if v_current = 'admin' and p_role <> 'admin' then
    if (
      select count(*)
      from public.user_roles ur
      where ur.role = 'admin'
    ) <= 1 then
      raise exception 'cannot remove the last administrator' using errcode = '23514';
    end if;
  end if;

  insert into public.user_roles (profile_id, role)
  values (p_profile_id, p_role)
  on conflict (profile_id) do update set role = excluded.role;

  insert into public.moderation_actions (moderator_id, target_profile_id, action, notes)
  values (
    app_private.current_profile_id(),
    p_profile_id,
    'set_role',
    v_current::text || ' -> ' || p_role::text
  );
end;
$$;

create or replace function public.admin_resolve_report(
  p_report_id uuid,
  p_status public.report_status,
  p_resolution_note text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_post_id uuid;
  v_comment_id uuid;
begin
  if not app_private.is_staff() then
    raise exception 'moderator role required' using errcode = '42501';
  end if;

  update public.reports
  set
    status = p_status,
    resolution_note = left(nullif(btrim(coalesce(p_resolution_note, '')), ''), 2000),
    resolved_by = case when p_status = 'open' then null else app_private.current_profile_id() end,
    resolved_at = case when p_status = 'open' then null else now() end
  where id = p_report_id
  returning post_id, comment_id into v_post_id, v_comment_id;

  if not found then
    raise exception 'report not found' using errcode = 'P0002';
  end if;

  insert into public.moderation_actions (moderator_id, target_post_id, target_comment_id, action, notes)
  values (
    app_private.current_profile_id(),
    v_post_id,
    v_comment_id,
    'resolve_report:' || p_status::text,
    left(nullif(btrim(coalesce(p_resolution_note, '')), ''), 2000)
  );
end;
$$;

revoke all on function public.admin_set_featured(uuid, boolean) from public, anon;
revoke all on function public.admin_moderate_post(uuid, public.post_moderation) from public, anon;
revoke all on function public.admin_moderate_comment(uuid, public.comment_status) from public, anon;
revoke all on function public.admin_approve_sensitive(uuid, boolean) from public, anon;
revoke all on function public.admin_set_role(uuid, public.app_role) from public, anon;
revoke all on function public.admin_resolve_report(uuid, public.report_status, text) from public, anon;

grant execute on function public.admin_set_featured(uuid, boolean) to authenticated;
grant execute on function public.admin_moderate_post(uuid, public.post_moderation) to authenticated;
grant execute on function public.admin_moderate_comment(uuid, public.comment_status) to authenticated;
grant execute on function public.admin_approve_sensitive(uuid, boolean) to authenticated;
grant execute on function public.admin_set_role(uuid, public.app_role) to authenticated;
grant execute on function public.admin_resolve_report(uuid, public.report_status, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Search (Postgres full text with the portuguese dictionary + unaccent;
-- a plain unaccented substring check is kept as a fallback for partial words).
-- security invoker means RLS still applies to the caller.
-- ---------------------------------------------------------------------------

create or replace function public.search_posts(
  p_query text,
  p_kind public.post_kind default null,
  p_limit integer default 20,
  p_offset integer default 0
)
returns table (
  id uuid,
  kind public.post_kind,
  slug text,
  title text,
  excerpt text,
  language public.content_language,
  category public.research_category,
  author_username text,
  author_display_name text,
  author_avatar_url text,
  author_deleted boolean,
  published_at timestamptz,
  upvote_count integer,
  comment_count integer,
  is_demo boolean,
  rank real
)
language sql
stable
security invoker
set search_path = ''
as $$
with q as (
  select
    websearch_to_tsquery('portuguese', extensions.unaccent(coalesce(p_query, ''))) as ptq,
    websearch_to_tsquery('simple', extensions.unaccent(lower(coalesce(p_query, '')))) as sq,
    extensions.unaccent(lower(btrim(coalesce(p_query, '')))) as raw
),
base as (
  select
    p.id,
    p.kind,
    p.slug,
    p.title,
    p.language,
    p.published_at,
    p.upvote_count,
    p.comment_count,
    p.is_demo,
    e.category,
    pr.username as author_username,
    pr.display_name as author_display_name,
    pr.avatar_url as author_avatar_url,
    (pr.deleted_at is not null) as author_deleted,
    coalesce(
      nullif(btrim(a.subtitle), ''),
      nullif(btrim(e.summary), ''),
      left(regexp_replace(coalesce(a.content_markdown, ''), '[#*_>`~\[\]()!-]+', ' ', 'g'), 240)
    ) as excerpt,
    concat_ws(
      ' ',
      p.title,
      a.subtitle,
      a.content_markdown,
      e.summary,
      e.research_question,
      e.hypothesis,
      e.methodology,
      e.results,
      e.conclusions,
      e.limitations,
      e.future_directions,
      array_to_string(e.models, ' '),
      array_to_string(e.datasets, ' '),
      array_to_string(e.metrics, ' '),
      (
        select string_agg(t.name, ' ')
        from public.post_tags pt
        join public.tags t on t.id = pt.tag_id
        where pt.post_id = p.id
      ),
      (
        select concat_ws(' ', r.owner, r.repo_name, r.description)
        from public.experiment_repositories r
        where r.experiment_id = p.id
      )
    ) as doc
  from public.posts p
  join public.profiles pr on pr.id = p.author_id
  left join public.articles a on a.post_id = p.id
  left join public.experiments e on e.post_id = p.id
  where p.deleted_at is null
    and p.status = 'published'
    and p.moderation_status = 'visible'
    and (
      (p_kind is not null and p.kind = p_kind)
      or (p_kind is null and p.kind in ('article', 'experiment'))
    )
    and (
      (p.kind = 'article' and a.post_id is not null)
      or p.kind = 'discussion'
      or (
        p.kind = 'experiment'
        and e.post_id is not null
        and (not e.sensitive or e.sensitive_approved_at is not null)
      )
    )
),
ranked as (
  select
    b.*,
    greatest(
      ts_rank(to_tsvector('portuguese', extensions.unaccent(coalesce(b.doc, ''))), q.ptq),
      ts_rank(to_tsvector('simple', extensions.unaccent(lower(coalesce(b.doc, '')))), q.sq) * 0.5,
      case
        when q.raw <> '' and strpos(extensions.unaccent(lower(coalesce(b.doc, ''))), q.raw) > 0
        then 0.01 else 0
      end
    ) as rank
  from base b cross join q
  where q.raw <> ''
    and (
      to_tsvector('portuguese', extensions.unaccent(coalesce(b.doc, ''))) @@ q.ptq
      or to_tsvector('simple', extensions.unaccent(lower(coalesce(b.doc, '')))) @@ q.sq
      or strpos(extensions.unaccent(lower(coalesce(b.doc, ''))), q.raw) > 0
    )
)
select
  r.id,
  r.kind,
  r.slug,
  r.title,
  r.excerpt,
  r.language,
  r.category,
  r.author_username,
  r.author_display_name,
  r.author_avatar_url,
  r.author_deleted,
  r.published_at,
  r.upvote_count,
  r.comment_count,
  r.is_demo,
  r.rank::real
from ranked r
where r.rank > 0
order by r.rank desc, r.published_at desc
limit least(greatest(coalesce(p_limit, 20), 1), 50)
offset greatest(coalesce(p_offset, 0), 0);
$$;

create or replace function public.search_people(
  p_query text,
  p_limit integer default 8
)
returns table (
  id uuid,
  username text,
  display_name text,
  avatar_url text,
  bio text,
  affiliation text,
  is_demo boolean
)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    p.id,
    p.username,
    p.display_name,
    p.avatar_url,
    p.bio,
    p.affiliation,
    p.is_demo
  from public.profiles p
  where p.deleted_at is null
    and char_length(btrim(coalesce(p_query, ''))) >= 2
    and strpos(
      extensions.unaccent(lower(
        concat_ws(' ', p.username, p.display_name, p.bio, p.affiliation, array_to_string(p.research_interests, ' '))
      )),
      extensions.unaccent(lower(btrim(p_query)))
    ) > 0
  order by p.display_name
  limit least(greatest(coalesce(p_limit, 8), 1), 20);
$$;

grant execute on function public.search_posts(text, public.post_kind, integer, integer) to anon, authenticated;
grant execute on function public.search_people(text, integer) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Storage buckets and policies (avatars + editor content images)
-- Only raster formats are accepted; SVG can carry scripts.
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('avatars', 'avatars', true, 2097152, array['image/jpeg', 'image/png', 'image/webp']),
  ('content', 'content', true, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'image/gif'])
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create policy storage_public_read_research_hub
  on storage.objects for select
  to anon, authenticated
  using (bucket_id in ('avatars', 'content'));

create policy storage_user_upload_research_hub
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id in ('avatars', 'content')
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy storage_user_update_research_hub
  on storage.objects for update
  to authenticated
  using (
    bucket_id in ('avatars', 'content')
    and (storage.foldername(name))[1] = auth.uid()::text
  )
  with check (
    bucket_id in ('avatars', 'content')
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy storage_user_delete_research_hub
  on storage.objects for delete
  to authenticated
  using (
    bucket_id in ('avatars', 'content')
    and (storage.foldername(name))[1] = auth.uid()::text
  );
