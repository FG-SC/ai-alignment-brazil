-- Phase 2 foundations: schema and RLS for private bookmarks, structured
-- evaluations, and replication/lineage relationships. These tables are not
-- exposed in the Phase 1 UI; they are here so collaboration features can be
-- added without reshaping content or versioning.

create table public.bookmarks (
  profile_id uuid not null references public.profiles (id) on delete cascade,
  post_id uuid not null references public.posts (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (profile_id, post_id)
);

create index bookmarks_post_idx on public.bookmarks (post_id);

create table public.experiment_evaluations (
  id uuid primary key default gen_random_uuid(),
  experiment_id uuid not null references public.experiments (post_id) on delete cascade,
  evaluator_id uuid not null references public.profiles (id) on delete cascade,
  methodological_quality smallint not null,
  reproducibility smallint not null,
  clarity smallint not null,
  originality smallint not null,
  usefulness smallint not null,
  comment text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint experiment_evaluations_unique unique (experiment_id, evaluator_id),
  constraint experiment_evaluations_scores_range check (
    methodological_quality between 1 and 5
    and reproducibility between 1 and 5
    and clarity between 1 and 5
    and originality between 1 and 5
    and usefulness between 1 and 5
  ),
  constraint experiment_evaluations_comment_length check (
    comment is null or char_length(comment) <= 2000
  )
);

create index experiment_evaluations_experiment_idx
  on public.experiment_evaluations (experiment_id);

create table public.experiment_relationships (
  id uuid primary key default gen_random_uuid(),
  parent_experiment_id uuid not null references public.experiments (post_id) on delete cascade,
  child_experiment_id uuid not null references public.experiments (post_id) on delete cascade,
  relation_type public.experiment_relation_type not null,
  target_version_id uuid not null references public.experiment_versions (id) on delete restrict,
  outcome public.replication_outcome,
  what_changed text not null,
  why_changed text,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  constraint experiment_relationships_not_self check (parent_experiment_id <> child_experiment_id),
  constraint experiment_relationships_unique unique (parent_experiment_id, child_experiment_id),
  constraint experiment_relationships_outcome check (
    (relation_type = 'replication' and outcome is not null)
    or (relation_type <> 'replication' and outcome is null)
  ),
  constraint experiment_relationships_what_changed_length check (
    char_length(trim(what_changed)) between 1 and 4000
  ),
  constraint experiment_relationships_why_changed_length check (
    why_changed is null or char_length(why_changed) <= 4000
  )
);

create index experiment_relationships_child_idx
  on public.experiment_relationships (child_experiment_id);
create index experiment_relationships_parent_idx
  on public.experiment_relationships (parent_experiment_id);

-- Private bookmarks: owners only.
alter table public.bookmarks enable row level security;

create policy bookmarks_owner_read
  on public.bookmarks for select
  to authenticated
  using (profile_id = app_private.current_profile_id());

create policy bookmarks_owner_insert
  on public.bookmarks for insert
  to authenticated
  with check (
    profile_id = app_private.current_profile_id()
    and app_private.can_read_post(post_id)
  );

create policy bookmarks_owner_delete
  on public.bookmarks for delete
  to authenticated
  using (profile_id = app_private.current_profile_id());

revoke all on table public.bookmarks from anon, authenticated;
grant select, delete on table public.bookmarks to authenticated;
grant insert (profile_id, post_id) on table public.bookmarks to authenticated;

-- Structured evaluations: readable with the experiment, written only by a
-- non-author who can access the published experiment.
alter table public.experiment_evaluations enable row level security;

create policy experiment_evaluations_read
  on public.experiment_evaluations for select
  to anon, authenticated
  using (app_private.can_read_post(experiment_id));

create policy experiment_evaluations_author_insert
  on public.experiment_evaluations for insert
  to authenticated
  with check (
    evaluator_id = app_private.current_profile_id()
    and app_private.can_vote(experiment_id)
  );

create policy experiment_evaluations_author_update
  on public.experiment_evaluations for update
  to authenticated
  using (evaluator_id = app_private.current_profile_id())
  with check (
    evaluator_id = app_private.current_profile_id()
    and app_private.can_vote(experiment_id)
  );

create policy experiment_evaluations_author_delete
  on public.experiment_evaluations for delete
  to authenticated
  using (evaluator_id = app_private.current_profile_id());

revoke all on table public.experiment_evaluations from anon, authenticated;
grant select on table public.experiment_evaluations to anon, authenticated;
grant insert (
  experiment_id, evaluator_id, methodological_quality, reproducibility,
  clarity, originality, usefulness, comment
) on table public.experiment_evaluations to authenticated;
grant update (
  methodological_quality, reproducibility, clarity, originality, usefulness, comment
) on table public.experiment_evaluations to authenticated;
grant delete on table public.experiment_evaluations to authenticated;

create trigger experiment_evaluations_set_updated_at
  before update on public.experiment_evaluations
  for each row execute function app_private.set_updated_at();

-- Lineage. Phase 1 exposes no UI and grants no writes: the replication
-- workflow (Phase 2) will write through vetted RPCs/trigger logic that checks
-- target versions and child authorship.
alter table public.experiment_relationships enable row level security;

create policy experiment_relationships_read
  on public.experiment_relationships for select
  to anon, authenticated
  using (
    app_private.can_read_post(parent_experiment_id)
    and app_private.can_read_post(child_experiment_id)
  );

revoke all on table public.experiment_relationships from anon, authenticated;
grant select on table public.experiment_relationships to anon, authenticated;
