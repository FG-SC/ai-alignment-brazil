# Architecture

## System at a glance

```text
Browser (pt-BR / en)
  │  HTML + React Server Components + small client islands
  ▼
Next.js 16 App Router on Vercel (gru1, São Paulo) or in the Docker image
  ├─ src/proxy.ts ──► next-intl middleware (pages) or Supabase cookie refresh (/api, /auth)
  ├─ Server Components / Server Actions ──► cookie-bound Supabase client
  ├─ /api/account/export ──► service role for export-only reads where needed
  ├─ /auth/callback, /auth/oauth ──► Supabase Auth
  └─ /sitemap.xml, /robots.txt ──► anon Supabase read
  ▼
Supabase (Postgres + Auth + Storage + PostgREST, sa-east-1)
  ├─ public schema: content tables, views/RPCs, storage metadata
  ├─ app_private schema: RLS helpers, triggers, rate limiting, audit internals
  ├─ auth schema: users and identities
  └─ storage: avatars (public read, own-folder writes), content (future)
```

The application is rendered on demand (cookies/session make pages dynamic). `robots.txt` is static; `sitemap.xml` is generated dynamically on each request from the public read RPC so newly published/approved content appears immediately and nothing from a stale build lingers. React's `cache()` is used per request to avoid fetching the same article/experiment record for metadata and page render. Client JavaScript is limited to interactive islands: editors/preview, mobile menu, user menu, locale switcher, report dialog, comment/reply forms, copy-citation dialog, vote forms (plain server-action forms), delete confirmation, demo sign-in forms, and the admin role/select controls.

## Routing and i18n

- `src/i18n/routing.ts` defines two locales: `pt-BR` (default, no prefix) and `en` (`/en` prefix), with localized pathnames for every page. `localePrefix: 'as-needed'`.
- `src/i18n/request.ts` validates the root `locale` param, loads `messages/{locale}.json`, and merges `messages/legal/{locale}.json`; timezone is `America/Sao_Paulo`.
- `src/i18n/navigation.ts` re-exports `Link`, `redirect`, `usePathname`, `useRouter` and `getPathname` from next-intl. Server pages/actions use `getPathname` for localized redirects and links.
- `src/i18n/switch-locale.ts` maps the current localized pathname to the target locale path, including dynamic slugs and query/hash preservation. It sorts static paths before dynamic templates.
- `src/proxy.ts` is the Next.js 16 proxy/middleware entry. For `/api/*` and `/auth/*` it only refreshes the Supabase session and returns the response. For pages it runs next-intl's middleware and copies any refreshed Supabase cookies onto the response. The matcher excludes static assets and files with extensions.
- Metadata (`generateMetadata`) is localized; article, experiment and profile detail pages emit Open Graph metadata and canonical URLs. Admin, settings, editor and non-public detail pages are `noindex`; a public detail page also becomes `noindex` if the viewer is seeing a draft/pending item via author/staff access.

Route files:

```text
src/app/[locale]/layout.tsx              Locale provider, fonts, global metadata
src/app/[locale]/(site)/layout.tsx       Header/footer, skip link, <main>
src/app/[locale]/(site)/loading.tsx      Shared page skeleton
src/app/[locale]/(site)/page.tsx         Home
src/app/[locale]/(site)/articles/…       List, detail, new, edit
src/app/[locale]/(site)/experiments/…    List, detail, new, edit
src/app/[locale]/(site)/people/[username]/page.tsx
src/app/[locale]/(site)/search/page.tsx
src/app/[locale]/(site)/settings/…       Profile and account
src/app/[locale]/(site)/admin/…          Overview, content, reports, people
src/app/[locale]/(site)/{guidelines,privacy,terms}/page.tsx
src/app/[locale]/(site)/{login,register,forgot-password,reset-password,verify-email}/page.tsx
src/app/[locale]/not-found.tsx
src/app/auth/callback/route.ts           PKCE code exchange or token_hash verifyOtp
src/app/auth/oauth/route.ts              Optional GitHub OAuth start
src/app/api/account/export/route.ts      LGPD JSON export
src/app/api/health/route.ts              Liveness endpoint for containers/load balancers
src/app/sitemap.ts, src/app/robots.ts
```

## Authentication and request context

- `@supabase/ssr`'s `createServerClient` in `src/lib/supabase/server.ts` stores the session in cookies using the Next.js `cookies()` API.
- `src/lib/auth.ts` provides `getSessionContext()` (request-cached), which validates the auth user, fetches the profile and role, and returns `{supabase, user, profile, role}`. `requireProfile`, `requireStaff` and `requireAdmin` either return that context or redirect/notFound with localized paths.
- Guards are convenience and UX; authorization is always re-enforced in SQL. Pages call the guard; actions independently load the session context and fail if it is missing.
- Middleware never authorizes application routes; it only refreshes sessions. RLS is the authority.
- Roles are stored only in `user_roles` (one row per profile). Demo accounts are seeded through the service role; demo sign-in is gated by `NEXT_PUBLIC_DEMO_MODE` and a server-side check.

## Domain model

| Table | Purpose | Key constraints |
| --- | --- | --- |
| `profiles` | Public researcher profile, linked 1:1 to `auth.users`. | Separate `id` (content FK) and `user_id` (`on delete set null`), so content survives account deletion. Owner can update only a column whitelist. |
| `user_roles` | Role per profile: `member`, `moderator`, `admin`. | Separate table; only admin RPC writes it; last-admin guard. |
| `posts` | Common publication record for `article` and `experiment` (the enum also reserves `discussion` for future use). | Kind, author, slug, status (`draft`/`published`/`archived`), visibility/moderation, counters, featured flags, timestamps. Slugs are unique and immutable once written. |
| `articles` | Article body and metadata. | `post_id` FK; content Markdown; license; reading time. |
| `article_revisions` | Immutable snapshots of article content/title on insert and edit. | Trigger-written; read-only to users. |
| `experiments` | Structured research fields and sensitive/publication metadata. | `post_id` FK; sensitive flag + approval fields; versioning. |
| `experiment_versions` | Immutable snapshots (experiment fields + repository snapshot) on publish and published changes. | Trigger-written; version number per experiment. |
| `experiment_repositories` | Pinned GitHub repository metadata and install instructions. | One per experiment; canonical URL; commit hash required to publish; metadata changes trigger a new version. |
| `article_experiments` | Many-to-many link from articles to experiments. | Authors may link to their own experiments (or public experiments they can read). |
| `tags`, `post_tags` | Human-readable tags normalized to slugs. | Max five tags per post, trigger-enforced; tags are reusable and searchable. |
| `votes` | Helpful/not-helpful vote per profile/post. | Composite PK; `value` in (-1, 1); self-votes blocked by RLS helper; triggers update counters. |
| `comments` | One-level threaded discussion. | Parent must belong to same post; depth 0 (top-level) or 1 (reply); moderation status; soft-delete via `deleted_at`; triggers maintain counts and rate limits. |
| `reports` | Member reports against posts or comments. | Target CHECK (one of post/comment); reasons; status; reporter/staff RLS and rate limiting. |
| `moderation_actions` | Audit log for admin actions. | Staff-read only; RPC-only writes; stores moderator, target post/comment/profile, action, notes. |
| `bookmarks` | Phase 2 foundation: private saved posts. | Owner-only RLS; not exposed in Phase 1 UI. |
| `experiment_evaluations` | Phase 2 foundation: structured scores + comment per evaluator. | Scores 1–5; unique evaluator/experiment; non-author gating; not exposed in Phase 1 UI. |
| `experiment_relationships` | Phase 2 foundation: replication/lineage edges with target version and outcome. | Distinct parent/child; replication requires outcome; select-only grants; writes intentionally deferred. |
| `write_rate_limits` (app_private) | Sliding-window rate-limit counters keyed by user/action. | Used by triggers; not exposed publicly. |

Migrations also create `avatars` and `content` storage buckets with public read and owner-folder write policies, and a set of GIN/btree indexes for feeds, comments, votes, search and lookups.

## Visibility model

There are two distinct notions:

1. **Can I read this row at all?** `app_private.can_read_post(post_id)` returns true for:
   - an authenticated staff member (moderator/admin), or
   - the post author, or
   - a published, non-deleted, visible post that is not an unapproved sensitive experiment.
   This backs the RLS SELECT policy on posts/comments/etc. It lets authors and staff inspect drafts and pending sensitive research through direct authorized reads.
2. **Should this row appear in a public product surface?** `app_private.post_is_public(...)` additionally requires:
   - published state and publication timestamp, not deleted,
   - moderation state that permits listing,
   - where relevant, `sensitive = false` or an explicit approval timestamp (and no reset), and
   - no sensitive-pending state even for staff.

Public listing RPCs (`public_post_cards`, `public_site_stats`, `public_community_members`, `public_category_counts`, `public_researcher_stats`, `search_posts`, `search_people`) are `security invoker`: RLS still applies to the caller, and the functions additionally apply `post_is_public` / public comment predicates rather than relying on RLS alone. This is deliberate: it prevents a staff viewer from accidentally seeing pending sensitive content in a feed or search result, and makes public counts identical for every viewer. Only `generate_post_slug`, the admin RPCs, and internal trigger/helper functions are `security definer` (with empty `search_path`). Admin pages use ordinary RLS SELECTs through the staff session; the pending-review queue lives in `/admin/conteudo`.

The `sitemap` uses the public RPC with pagination (`p_limit: 50`), so sensitive/draft content never appears in XML. `robots.txt` disallows `/admin`, `/settings`, `/auth` and `/api`.

## Read paths

- **Home** calls `public_site_stats`, `public_post_cards` (featured experiments, feed tabs), `public_category_counts`, and `public_community_members` in parallel.
- **Articles/experiments listings** call `public_post_cards` with kind/category/stage/tag/featured/sort/limit/offset and render pagination; totals come from the same RPC's `total_count`.
- **Detail pages** query `posts` with embedded `articles` or `experiments`, author, tags, and linked experiments/articles; repository metadata is fetched in a separate query because `experiment_repositories` references `experiments`, not `posts`; versions are read for the current version and repository snapshot. Detail pages use RLS-aware selects, so an author/staff can open their draft/pending item by direct URL, while other visitors get a 404. Related items and comments are fetched separately and filtered to public/visible rows.
- **Profiles** call `public_researcher_stats` and `public_post_cards` for public work; self-only extra queries show drafts/archived/pending research with status badges.
- **Search** uses `search_posts` and `search_people`; query strings are normalized and blank/too-short/special input is handled in the page. Search covers post text, tag labels, repository names/descriptions and experiment summaries. The page groups post and people results; invalid/empty queries show an intentional empty state.
- **Comments** are fetched for a post with author profiles and joined into a two-level tree. Orphaned replies (top-level parent hidden or missing) are promoted server-side.

## Write paths

Server Actions in `src/actions/`:

| File | Actions |
| --- | --- |
| `auth.ts` | `signInAction`, `signUpAction`, `signInDemoAction`, `forgotPasswordAction`, `resetPasswordAction`, `resendVerificationAction`, `signOutAction`. |
| `articles.ts` | `saveArticleAction` (draft/publish), `archiveArticleAction`. |
| `experiments.ts` | `saveExperimentAction` (draft/publish), `archiveExperimentAction`. |
| `social.ts` | `voteAction`, `addCommentAction`, `deleteCommentAction`, `reportContentAction`. |
| `profile.ts` | `updateProfileAction` (text + optional avatar), `deleteAccountAction`. |
| `admin.ts` | `featurePostAction`, `moderatePostAction`, `approveSensitiveAction`, `resolveReportAction`, `hideReportedContentAction`, `setRoleAction`. |

All actions use Zod schemas (`src/lib/validation.ts`) with translated error keys, return a typed `ActionState`, and revalidate paths after writes. Admin actions use the database RPCs and redirect back to the relevant admin screen with a `done`/`error` query flag for feedback; admin pages derive a translated flash from that flag.

Database triggers and RPCs (not the actions) enforce the hard rules:

- **Publication fields** (`set_post_publication_fields`): sets `published_at` on first publish, clears featured flags when unpublishing/archiving, and maintains updated timestamps.
- **Slug immutability and uniqueness** (`generate_post_slug`, `posts` trigger): slugs are generated from the title with accent folding and a numeric suffix when needed. Edits never change a live slug.
- **Revision/version snapshots**: article inserts/content updates append `article_revisions`; experiment version snapshots are appended at publish, on published experiment changes, and via repository triggers that also reset sensitive approval. Triggers skip unchanged content.
- **Repository commit requirement**: `require_repo_commit_on_publish` blocks publishing an experiment that has a repository row without a resolved commit; `require_repo_commit_on_repository` prevents clearing/missing commit on repository updates when the parent is published. Repository metadata changes bump versions and invalidate sensitive approval.
- **Counters**: vote and comment triggers keep `upvote_count`, `downvote_count`, `comment_count` in sync; users cannot write those columns.
- **Comment depth and status**: triggers set depth (0 top-level, 1 reply), reject deeper replies, enforce parent/post consistency, and hide deleted/hidden comments from public reads while keeping threads coherent.
- **Rate limits**: `enforce_write_rate_limit` + `consume_rate_limit` implement per-user sliding windows (posts 20/hour; comments 30/10 min; reports 10/hour; votes 120/hour). Actions translate rate-limit errors to friendly messages. Rejections occur at the DB, so direct API abuse is limited too.
- **Tag guards**: max 5 tags per post; tag labels trimmed and slugged; tags are upserted by author.
- **Account lifecycle**: `handle_new_user` creates the profile from auth metadata (sanitizing username/display name); `anonymize_deleted_user` runs before auth user deletion and recreates the profile as "Conta removida" with personal fields cleared, `deleted_at` set, and username anonymized while keeping the profile id so content remains attributed. FK `user_id` is set null.
- **Admin RPCs**: `admin_set_featured`, `admin_moderate_post`, `admin_moderate_comment`, `admin_approve_sensitive`, `admin_set_role`, `admin_resolve_report` each check the caller's role, validate target state, update content and insert a `moderation_actions` row. `admin_set_role` refuses to demote the last admin. Client-side role checks are not relied upon.
- **Storage**: avatar upload path is `${auth.uid()}/avatar-${timestamp}.${ext}`; policies allow public read and owner-folder writes; the action validates magic bytes and size before upload and updates `profiles.avatar_url`. Old avatar objects are cleaned up best-effort on account deletion.
- **Account deletion**: action checks session, verifies the typed username matches, prevents deleting the last admin, deletes avatar objects, deletes the auth user via the server-only admin client, signs out, and redirects to the login page with a status flag. Public research is retained and anonymized; the profile is not hard-deleted.

### Post creation and RETURNING

PostgreSQL/PostgREST applies SELECT policies to `INSERT ... RETURNING`. For a newly created draft, the `can_read_post()` helper runs inside the statement and cannot yet see the row, so `RETURNING` fails. The article and experiment actions therefore insert without returning and read the row back by `(kind, slug)` in the next statement. This is an intentional pattern; keep it when adding new post types. See `AGENTS.md`.

### Repository metadata

`src/lib/github.ts` validates/normalizes GitHub URLs, commit hashes and branch names. `src/lib/github-server.ts` is server-only and fetches public GitHub metadata (`/repos/{owner}/{repo}` and `/commits/{branch}`), with a short in-memory cache (when used) and optional `GITHUB_TOKEN` authorization. Saving an experiment with a repository:
- requires a canonical `https://github.com/owner/repo` URL;
- resolves the branch (default branch when blank) and a 40-char commit SHA at save time;
- stores description, language, stars, license and repository update timestamp;
- stores the author-provided installation/reproduction Markdown separately;
- requires a commit before publication.
The platform never clones, installs or executes repository code. The detail page labels installation instructions as untrusted and displays them as Markdown (code blocks included) without execution.

## Search

`search_posts` and `search_people` are `security invoker` RPCs that apply public visibility predicates (with RLS as an additional layer) and return ordered results. Post search combines weighted text search across title, summary/subtitle, content, tags, repository names/descriptions and experiment summary with a recency tiebreaker. People search matches display name, username, affiliation, bio and research interests. Both cap result counts and are callable by anon and authenticated users. Repository *names* and descriptions are searchable, but repository code/content is not fetched or indexed. Tags are indexed by their display label and slug.

## Caching, revalidation and dynamic rendering

- Most pages read cookies (session/header) and are therefore dynamic; the build output lists them as dynamic server-rendered routes.
- React `cache()` deduplicates detail-record reads between `generateMetadata` and the page render.
- Server Actions call `revalidatePath('/', 'layout')` where data across pages changes (votes, comments, publishes, moderation, profile updates), which invalidates the client router cache for subsequent navigations. Content correctness still comes from live database reads on each request.
- The sitemap is generated per request (`dynamic = 'force-dynamic'`) and queries the public RPC; the robots route is static. The public RPC is the only source, so drafts and pending sensitive items are never emitted.

## UI and design system

- The design is editorial and warm: cream "paper" background, deep ink text, cobalt primary accent, Newsreader display serif for headlines, Inter for UI and JetBrains Mono for metadata/code. Cards are quiet, borders are warm-gray, and metadata uses small uppercase tracking labels.
- Reusable primitives in `src/components/ui/` (Button, Input, Textarea, Label, Badge, Alert, Card, Avatar, Dialog) are styled with Tailwind and class-variance-authority; `cn()` merges classes.
- Cards (`post-card.tsx`) separate Article and Experiment visuals, show content language, status badges, tags, author avatar/name, date, reading time or stage, and use semantic links.
- Accessibility: skip link, landmark roles, labelled form controls, `aria-invalid`/`aria-describedby` error wiring, `aria-pressed` vote toggles, `aria-live` status regions for form feedback, focus-visible rings, accessible dialog focus trapping via Radix Dialog, mobile menu `aria-expanded`/`aria-controls` and Escape/body-scroll handling, decorative icons marked `aria-hidden`.
- Responsive behavior: mobile header collapses to a menu; listings switch from grids to single columns; detail pages move the facts sidebar below content; tables become scrollable/stacked. The E2E test asserts no horizontal overflow at 390px on the home page.

## Repository metadata / version snapshot composition

`experiment_versions.content` stores a JSON snapshot at trigger time containing the experiment's structured fields, linked contributors, license, sensitive flag as relevant, and a repository snapshot (`url`, `owner`, `repo_name`, `branch`, `commit_hash`, `installation_markdown`, metadata). The public experiment page resolves the latest version row and uses its repository snapshot for the commit display when available; repository detail is read from the current repository row and version. New versions are appended rather than mutating old ones, so citations to a version remain meaningful. Full history browsing remains Phase 2.

## Why these choices

- **Separate roles table + column grants** keeps the public profile row safe to read/modify and blocks mass-assignment privilege escalation.
- **Public reads through RPCs** avoid subtly different visibility between home, search, listings, profiles and sitemap, and guarantee pending sensitive research cannot appear in any public surface even for staff.
- **Database-enforced versioning/commit pinning** makes provenance a property of the data, not of a UI checkbox.
- **Anonymous public discovery, authenticated contributions** keeps reading and search frictionless while reducing abuse.
- **Markdown + source storage** gives authors a transparent, portable format and supports math/code without a heavy editor; rendering is sanitized by default.
- **Service-role only at the edge of account deletion/export and tests/seed** limits blast radius; regular product paths never use it.
- **Localized pathnames** improve SEO and shareability for Portuguese content while keeping English URLs natural.
