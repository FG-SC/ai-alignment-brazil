-- Core research hub schema.
-- Phase 1 tables plus schema foundations needed for collaboration in Phase 2.
-- Content lives behind a shared `posts` parent so comments, votes, reports and tags
-- can use real foreign keys instead of polymorphic target_type/target_id columns.

create extension if not exists unaccent with schema extensions;

create schema if not exists app_private;

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------

create type public.app_role as enum ('member', 'moderator', 'admin');

create type public.post_kind as enum ('article', 'experiment', 'discussion');

create type public.post_status as enum ('draft', 'published', 'archived');

create type public.post_moderation as enum ('visible', 'hidden', 'removed');

create type public.content_language as enum ('pt-BR', 'en');

create type public.research_category as enum (
  'mechanistic_interpretability',
  'scalable_oversight',
  'rlhf_preference_learning',
  'constitutional_ai',
  'reward_hacking',
  'deceptive_alignment',
  'adversarial_robustness',
  'evaluations_benchmarking',
  'corrigibility',
  'governance_policy',
  'multi_agent_alignment',
  'self_improvement',
  'ai_control',
  'emergent_behavior',
  'other'
);

create type public.experiment_stage as enum (
  'proposed',
  'in_progress',
  'published',
  'archived'
);

create type public.experiment_relation_type as enum (
  'replication',
  'variation',
  'extension',
  'challenge'
);

create type public.replication_outcome as enum (
  'reproduced',
  'partial',
  'failed',
  'inconclusive'
);

create type public.comment_status as enum ('visible', 'hidden', 'removed');

create type public.report_status as enum ('open', 'resolved', 'dismissed');

create type public.report_reason as enum (
  'spam',
  'harassment',
  'misinformation',
  'safety',
  'copyright',
  'other'
);

create type public.license_code as enum (
  'CC-BY-4.0',
  'CC-BY-SA-4.0',
  'CC0-1.0',
  'MIT',
  'Apache-2.0',
  'all-rights-reserved'
);

-- ---------------------------------------------------------------------------
-- Identity
-- ---------------------------------------------------------------------------

create table public.profiles (
  id uuid primary key default gen_random_uuid(),
  -- Deliberately a separate profile id from auth.users. A deleted auth user
  -- leaves the profile row behind so research lineage survives; the trigger
  -- below anonymizes all personal fields.
  user_id uuid unique references auth.users (id) on delete set null,
  username text not null unique,
  display_name text not null,
  avatar_url text,
  bio text,
  location text,
  affiliation text,
  research_interests text[] not null default '{}'::text[],
  github_url text,
  website_url text,
  linkedin_url text,
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint profiles_username_format check (username ~ '^[a-z0-9_]{3,30}$'),
  constraint profiles_display_name_length check (char_length(display_name) between 2 and 80),
  constraint profiles_bio_length check (bio is null or char_length(bio) <= 600),
  constraint profiles_location_length check (location is null or char_length(location) <= 120),
  constraint profiles_affiliation_length check (affiliation is null or char_length(affiliation) <= 160),
  constraint profiles_interests_limit check (cardinality(research_interests) <= 15),
  constraint profiles_url_length check (
    (github_url is null or char_length(github_url) <= 300)
    and (website_url is null or char_length(website_url) <= 300)
    and (linkedin_url is null or char_length(linkedin_url) <= 300)
  )
);

comment on table public.profiles is
  'Public researcher profile. Personal fields are anonymized before auth records are deleted.';

create table public.user_roles (
  profile_id uuid primary key references public.profiles (id) on delete cascade,
  role public.app_role not null default 'member',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.user_roles is
  'Authorization data kept separate from profiles so users cannot update their own role.';

-- ---------------------------------------------------------------------------
-- Shared content parent
-- ---------------------------------------------------------------------------

create table public.posts (
  id uuid primary key default gen_random_uuid(),
  kind public.post_kind not null,
  author_id uuid not null references public.profiles (id) on delete restrict,
  slug text not null,
  title text not null,
  language public.content_language not null default 'pt-BR',
  status public.post_status not null default 'draft',
  moderation_status public.post_moderation not null default 'visible',
  is_featured boolean not null default false,
  featured_at timestamptz,
  featured_by uuid references public.profiles (id) on delete set null,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  is_demo boolean not null default false,
  upvote_count integer not null default 0,
  downvote_count integer not null default 0,
  comment_count integer not null default 0,
  constraint posts_slug_format check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$' and char_length(slug) <= 90),
  constraint posts_title_length check (char_length(title) between 3 and 200),
  constraint posts_counts_nonnegative check (
    upvote_count >= 0 and downvote_count >= 0 and comment_count >= 0
  ),
  constraint posts_kind_slug_key unique (kind, slug)
);

comment on column public.posts.moderation_status is
  'Set only by moderation RPCs; authors cannot edit it.';
comment on column public.posts.upvote_count is
  'Denormalized by trigger. Not user-writable, so authors cannot inflate their own metrics.';

create index posts_public_feed_idx
  on public.posts (kind, status, published_at desc)
  where deleted_at is null;
create index posts_author_idx on public.posts (author_id);
create index posts_featured_idx on public.posts (is_featured, published_at desc)
  where is_featured and status = 'published' and deleted_at is null;
create index posts_moderation_idx on public.posts (moderation_status);

-- ---------------------------------------------------------------------------
-- Articles
-- ---------------------------------------------------------------------------

create table public.articles (
  post_id uuid primary key references public.posts (id) on delete cascade,
  subtitle text not null default '',
  content_markdown text not null default '',
  cover_image_url text,
  license public.license_code not null default 'CC-BY-4.0',
  reading_minutes integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint articles_subtitle_length check (char_length(subtitle) <= 300),
  constraint articles_reading_minutes_range check (reading_minutes between 0 and 999)
);

create table public.article_revisions (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts (id) on delete cascade,
  revision_number integer not null,
  title text not null,
  subtitle text not null,
  content_markdown text not null,
  content_hash text not null,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  constraint article_revisions_post_number_key unique (post_id, revision_number),
  constraint article_revisions_number_positive check (revision_number > 0)
);

-- ---------------------------------------------------------------------------
-- Experiments
-- ---------------------------------------------------------------------------

create table public.experiments (
  post_id uuid primary key references public.posts (id) on delete cascade,
  summary text not null default '',
  research_question text not null default '',
  hypothesis text not null default '',
  category public.research_category not null default 'other',
  stage public.experiment_stage not null default 'proposed',
  methodology text not null default '',
  models text[] not null default '{}'::text[],
  datasets text[] not null default '{}'::text[],
  metrics text[] not null default '{}'::text[],
  results text not null default '',
  conclusions text not null default '',
  limitations text not null default '',
  future_directions text not null default '',
  contributors text[] not null default '{}'::text[],
  license public.license_code not null default 'CC-BY-4.0',
  sensitive boolean not null default false,
  sensitive_approved_at timestamptz,
  sensitive_approved_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint experiments_summary_length check (char_length(summary) <= 600),
  constraint experiments_arrays_limit check (
    cardinality(models) <= 50
    and cardinality(datasets) <= 50
    and cardinality(metrics) <= 50
    and cardinality(contributors) <= 30
  )
);

comment on column public.experiments.sensitive is
  'Author-declared sensitive research (e.g. working jailbreaks) that needs moderator approval.';
comment on column public.experiments.sensitive_approved_at is
  'Set or cleared only by moderator RPCs. Editing sensitive content clears approval automatically.';

create index experiments_category_idx on public.experiments (category);
create index experiments_stage_idx on public.experiments (stage);
create index experiments_sensitive_queue_idx
  on public.experiments (sensitive, sensitive_approved_at)
  where sensitive and sensitive_approved_at is null;

-- Immutable published snapshots. Replication links (Phase 2) target a version,
-- never a moving branch or an edited "current" experiment.
create table public.experiment_versions (
  id uuid primary key default gen_random_uuid(),
  experiment_id uuid not null references public.experiments (post_id) on delete cascade,
  version_number integer not null,
  content jsonb not null,
  content_hash text not null,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  constraint experiment_versions_experiment_number_key unique (experiment_id, version_number),
  constraint experiment_versions_number_positive check (version_number > 0)
);

comment on table public.experiment_versions is
  'Immutable snapshots written by trigger whenever a published experiment or its repository commit changes.';

create table public.experiment_repositories (
  id uuid primary key default gen_random_uuid(),
  experiment_id uuid not null unique references public.experiments (post_id) on delete cascade,
  url text not null,
  owner text not null,
  repo_name text not null,
  branch text,
  commit_hash text,
  installation_markdown text not null default '',
  description text,
  language text,
  stars integer,
  license text,
  repo_updated_at timestamptz,
  fetched_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint experiment_repositories_url_github check (
    url ~ '^https://github\.com/[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$'
  ),
  constraint experiment_repositories_commit_format check (
    commit_hash is null or commit_hash ~ '^[0-9a-f]{7,40}$'
  ),
  constraint experiment_repositories_stars_nonnegative check (stars is null or stars >= 0)
);

-- Articles may point to the experiments they discuss. Kept as a real join table
-- so the public article page can render experiment/repository links.
create table public.article_experiments (
  article_id uuid not null references public.articles (post_id) on delete cascade,
  experiment_id uuid not null references public.experiments (post_id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (article_id, experiment_id),
  constraint article_experiments_not_self check (article_id <> experiment_id)
);

create index article_experiments_experiment_idx on public.article_experiments (experiment_id);

-- ---------------------------------------------------------------------------
-- Tags, votes, comments
-- ---------------------------------------------------------------------------

create table public.tags (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  created_at timestamptz not null default now(),
  constraint tags_slug_format check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$' and char_length(slug) <= 40),
  constraint tags_name_length check (char_length(name) between 1 and 40)
);

create table public.post_tags (
  post_id uuid not null references public.posts (id) on delete cascade,
  tag_id uuid not null references public.tags (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, tag_id)
);

create index post_tags_tag_idx on public.post_tags (tag_id);

create table public.votes (
  post_id uuid not null references public.posts (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  value smallint not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (post_id, profile_id),
  constraint votes_value_check check (value in (-1, 1))
);

create table public.comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts (id) on delete cascade,
  author_id uuid not null references public.profiles (id) on delete restrict,
  parent_id uuid references public.comments (id) on delete set null,
  depth smallint not null default 0,
  body text not null,
  status public.comment_status not null default 'visible',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint comments_body_length check (char_length(trim(body)) between 1 and 5000),
  constraint comments_depth_check check (depth between 0 and 1)
);

create index comments_post_idx on public.comments (post_id, created_at);
create index comments_parent_idx on public.comments (parent_id);
create index comments_author_idx on public.comments (author_id);

-- ---------------------------------------------------------------------------
-- Reports and audit trail
-- ---------------------------------------------------------------------------

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles (id) on delete cascade,
  post_id uuid references public.posts (id) on delete cascade,
  comment_id uuid references public.comments (id) on delete cascade,
  reason public.report_reason not null,
  details text,
  status public.report_status not null default 'open',
  resolution_note text,
  resolved_by uuid references public.profiles (id) on delete set null,
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint reports_one_target check (num_nonnulls(post_id, comment_id) = 1),
  constraint reports_details_length check (details is null or char_length(details) <= 1200)
);

create unique index reports_one_open_post_report
  on public.reports (reporter_id, post_id)
  where status = 'open' and post_id is not null;
create unique index reports_one_open_comment_report
  on public.reports (reporter_id, comment_id)
  where status = 'open' and comment_id is not null;
create index reports_status_idx on public.reports (status, created_at desc);

create table public.moderation_actions (
  id uuid primary key default gen_random_uuid(),
  moderator_id uuid not null references public.profiles (id) on delete restrict,
  target_post_id uuid references public.posts (id) on delete cascade,
  target_comment_id uuid references public.comments (id) on delete cascade,
  target_profile_id uuid references public.profiles (id) on delete cascade,
  action text not null,
  notes text,
  created_at timestamptz not null default now(),
  constraint moderation_actions_one_target check (
    num_nonnulls(target_post_id, target_comment_id, target_profile_id) = 1
  ),
  constraint moderation_actions_action_length check (char_length(action) between 2 and 80),
  constraint moderation_actions_notes_length check (notes is null or char_length(notes) <= 2000)
);

create index moderation_actions_target_post_idx on public.moderation_actions (target_post_id);
create index moderation_actions_created_idx on public.moderation_actions (created_at desc);

-- ---------------------------------------------------------------------------
-- Trigger scaffolding
-- ---------------------------------------------------------------------------

create or replace function app_private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function app_private.set_updated_at();
