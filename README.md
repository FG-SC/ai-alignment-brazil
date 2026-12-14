# Alinhamento Brasil

[![CI](https://github.com/FG-SC/ai-alignment-brazil/actions/workflows/ci.yml/badge.svg)](https://github.com/FG-SC/ai-alignment-brazil/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

**Live:** <https://ai-alignment-brazil.vercel.app> · **Repo:** <https://github.com/FG-SC/ai-alignment-brazil>

Open infrastructure for the Brazilian AI Alignment / AI Safety community: a bilingual (pt-BR first, English second) platform to publish research articles and structured experiments, connect experiments to pinned GitHub repositories, discuss results, and moderate community-generated research responsibly.

The working product name is **Alinhamento Brasil**; it is configurable through `NEXT_PUBLIC_SITE_NAME`. This repository is a working Phase 1 MVP — not a static mock-up — with a real Supabase/Postgres backend, Row Level Security, authentication, editorial workflows, moderation, search, LGPD account controls, automated tests, and deployment documentation.

> **Resumo em português.** O repositório entrega o MVP da Fase 1: artigos e experimentos estruturados em português (com interface em inglês em `/en`), repositórios GitHub fixados por commit, votos, comentários, busca, perfis, moderação, aprovação de pesquisas sensíveis, exportação/exclusão de conta (LGPD) e conteúdo de demonstração. O banco usa RLS e funções de leitura pública que nunca expõem rascunhos ou pesquisas sensíveis pendentes. Consulte [docs/architecture.md](docs/architecture.md) para a arquitetura, [docs/deployment.md](docs/deployment.md) para publicar em produção (Supabase em São Paulo e Vercel em `gru1`) e [docs/testing.md](docs/testing.md) para testes.

## Screens

Screenshots from the seeded demonstration environment (fictional people/content; labelled "Demonstração"):

| Home | Experiment detail with pinned repository |
| --- | --- |
| ![Home page with editorial hero, research cycle and featured experiments](docs/screenshots/home.png) | ![Structured experiment page with repository metadata, commit, warning and installation instructions](docs/screenshots/experiment.png) |
| **Article** | **Admin content and sensitive-research queue** |
| ![Article page with rendered Markdown, math and metadata](docs/screenshots/article.png) | ![Admin content page showing the pending sensitive experiment and moderation actions](docs/screenshots/admin-content.png) |

Mobile home (`390px`):

![Mobile home page](docs/screenshots/mobile-home.png)

## Table of contents

- [What is in Phase 1](#what-is-in-phase-1)
- [Explicitly deferred](#explicitly-deferred)
- [Stack](#stack)
- [Quick start](#quick-start)
- [Docker](#docker)
- [Demo accounts](#demo-accounts)
- [Environment variables](#environment-variables)
- [Database and seed](#database-and-seed)
- [Tests](#tests)
- [Project structure](#project-structure)
- [How the main flows work](#how-the-main-flows-work)
- [Security, privacy and moderation](#security-privacy-and-moderation)
- [Deployment](#deployment)
- [Documentation](#documentation)
- [License](#license)
- [Known limitations and next steps](#known-limitations-and-next-steps)

## What is in Phase 1

| Area | Delivered |
| --- | --- |
| Public discovery | Home page with editorial hero, featured experiments, feed tabs (latest, most discussed, editor picks), research areas, community members; article and experiment listings with tag/category/stage filters, sorting and pagination; full-text search across posts, tags and repository metadata, plus people search. |
| Articles | Markdown articles with GFM tables, task lists and syntax-highlighted code; KaTeX math (`$...$` and `$$...$$`); cover image URL; language, license, tags, related experiments and reading time; immutable revisions; draft/publish/archive; edit; citation (BibTeX) copy; report; comments; votes. |
| Structured experiments | Research question, hypothesis, methodology, models, datasets, metrics, results, conclusions, limitations, future directions, collaborators, topic/stage/category, license, sensitive flag; immutable version snapshots; pinned GitHub repository with branch, commit SHA, language, stars, license and installation instructions; articles can link to an experiment from the article editor; citation includes version and commit. |
| GitHub integration | Public GitHub repository metadata fetched server-side at save/seed time (optional `GITHUB_TOKEN`), normalized repository URLs, commit pinning enforced by a database trigger before an experiment with a repository can be published, and a visible warning that the platform never executes submitted code. |
| Community | Authenticated helpful/not-helpful votes (one per member, self-votes blocked); one-level threaded comments; reporting of posts and comments; public researcher profiles with contribution counts, links and authored work; private view of own drafts/archived/pending items. |
| Accounts | Email/password registration with email confirmation, login, password recovery, GitHub OAuth behind a flag (enabled in the current deployment); profile editing (bio, affiliation, location, research interests, links, raster avatar); data export JSON; account deletion with username confirmation and profile anonymization. |
| Moderation | Roles in a separate `user_roles` table (member, moderator, admin); report queue; archive/dismiss reports; hide reported content; hide, restore or remove whole posts; feature/unfeature posts in editorial selections; review queue for sensitive research; role management with last-admin protection; audit trail in `moderation_actions`. |
| Legal and trust | pt-BR/English community guidelines, privacy policy and terms (LGPD-oriented), contact email; security headers; authenticated-only writes; Postgres rate limits; upload restrictions; no raw HTML rendering; no server-side execution of submitted repositories. |
| Operations | Local Supabase stack with migrations, buckets and demo seed; configurable deployment env; SEO metadata/Open Graph, sitemap and robots; engineering docs, unit tests, RLS integration tests and Playwright E2E tests. |

The interface is available in Brazilian Portuguese at the root and in English under `/en`. Content language is metadata (an English UI can display Portuguese research and vice versa). All navigation, forms, validation messages, legal documents and seeded content are available in both languages.

## Explicitly deferred

These are intentionally **not** in the Phase 1 UI, in line with a strict MVP scope:

- Replication workflow UI, lineage graphs and structured experiment evaluations — schema foundations exist (`experiment_relationships`, `experiment_evaluations`, `bookmarks`).
- Bookmarks UI, notifications, direct messages, dedicated discussions, events/hackathons, leaderboards.
- Distinct "author" role: all members can publish; moderators and admins curate and moderate.
- Rich-text/WYSIWYG editing; Markdown is the source format. Article image uploads other than avatar uploads; external image URLs are supported.
- Admin editing of legal documents/guidelines through the UI (legal content lives in `messages/legal/*` and is versioned with the code).
- Branded, domain-verified email delivery: confirmation and recovery templates are localized and versioned under [`docs/email-templates/`](docs/email-templates/README.md), but the current deployment sends through a Gmail SMTP relay; a custom domain plus a dedicated provider (Resend/SES/Postmark) with SPF/DKIM/DMARC, and localized templates for the remaining Supabase notifications, remain follow-ups.

## Stack

- **Next.js 16.5** App Router (Turbopack), React 19, TypeScript strict, Server Actions.
- **Tailwind CSS v4** (via `@tailwindcss/turbopack`) with shadcn-style primitives, Radix primitives, Lucide icons; Newsreader display serif + Inter UI sans + JetBrains Mono.
- **next-intl 4** with localized pathnames (`/artigos` ↔ `/en/articles`), root-params API and localized metadata.
- **Supabase**: Postgres, Auth, Storage, PostgREST; `@supabase/ssr` cookie sessions; Row Level Security and column-level grants; SQL triggers, RPCs and private helper schema.
- **Markdown**: `react-markdown` + `remark-gfm` + `remark-math` + `rehype-katex` + `rehype-highlight`; raw HTML disabled.
- **Validation**: Zod 4 with translation keys as messages.
- **Tests**: Vitest (unit + RLS integration), Playwright (E2E), local Mailpit for verification email.
- **Tooling**: ESLint 10, Prettier, `tsx`, Supabase CLI (devDependency).

## Quick start

Prerequisites: Node.js 22+ (developed on Node 24), npm, Docker Desktop, and internet access for the first Supabase image pull and for seeding live GitHub metadata.

```powershell
npm install

# Windows PowerShell. On macOS/Linux: cp .env.local.example .env.local
Copy-Item .env.local.example .env.local

npm run db:setup    # supabase start + db reset (migrations) + demo seed
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). The local stack exposes:

| Service | URL |
| --- | --- |
| App | http://localhost:3000 |
| Supabase API | http://127.0.0.1:54321 |
| Postgres | `postgresql://postgres:postgres@127.0.0.1:54322/postgres` |
| Supabase Studio | http://127.0.0.1:54323 |
| Mailpit (email inbox) | http://127.0.0.1:54324 |

`npm run db:status` prints the local API URL and keys. `.env.local.example` contains the standard local keys; if your CLI prints different keys, copy those into `.env.local` instead. The seed needs network access because it resolves real GitHub repository metadata and commit SHAs; if GitHub's unauthenticated rate limit is hit, set `GITHUB_TOKEN` in `.env.local` and re-run `npm run db:seed`.

> **Windows note.** This project was developed on Windows with Docker Desktop. If the Supabase CLI cannot reach Docker's named pipe from PowerShell (a known Docker/pipe permissions issue in some sandboxes), run the Supabase CLI from WSL 2 using the same project folder, while keeping `npm run dev` on Windows. The Supabase commands in `package.json` are plain CLI invocations and work normally in a regular terminal where Docker is reachable.

Optional checks after setup:

```powershell
npm run lint
npm run typecheck
npm test
npm run test:rls
npm run test:e2e
npm run build
```

For the containerized app, see [Docker](#docker).

## Docker

The web app ships as a multi-stage production image (`Dockerfile`) using Next.js standalone output, a non-root runtime user, health checks and runtime-only secrets. `compose.yaml` runs the app as a container and points it at a Supabase backend. Locally, the Supabase CLI already runs Postgres, Auth, PostgREST, Storage, Studio and Mailpit as containers; in production you can use a hosted Supabase project or the official self-hosted Supabase Docker stack (see [docs/self-hosting.md](docs/self-hosting.md)).

**Local stack (Supabase CLI + app container on the same Docker network):**

```powershell
# Backend containers (Postgres, Auth, API, Storage, Studio, Mailpit) + migrations + demo seed
npm run db:setup

# App container configuration
Copy-Item .env.docker.example .env.docker

# Build + start the app at http://localhost:3000 (joins the Supabase Docker network)
npm run docker:local:up

# Useful
npm run docker:local:logs
npm run docker:local:down
```

- `compose.local.yaml` attaches the app container to the Supabase CLI's Docker network (`supabase_network_ai-alignment-brazil`, created from `project_id` in `supabase/config.jsonc`) and points `NEXT_PUBLIC_SUPABASE_URL` at the internal gateway alias `http://kong:8000`. That avoids `host.docker.internal` round trips and makes the local app+backend fully container-to-container. If you change the Supabase project id, set `SUPABASE_DOCKER_NETWORK` or update `compose.local.yaml`.
- Base `compose.yaml` (without the local overlay) is for hosted Supabase or internet-facing self-hosting. It can also reach a local Supabase CLI stack via `NEXT_PUBLIC_SUPABASE_URL=http://host.docker.internal:54321` (mapped in the compose file), and uses `npm run docker:up` / `docker:down`.
- `NEXT_PUBLIC_SITE_URL` stays `http://localhost:3000` locally so email links and the browser reach the app. `NEXT_PUBLIC_*` values are compiled into the Next.js build; **rebuild** (`npm run docker:local:up` or `npm run docker:build`) after changing them. Server-only secrets (`SUPABASE_SERVICE_ROLE_KEY`, `GITHUB_TOKEN`) are passed at runtime and never baked into the image.
- The image exposes `GET /api/health` (used by the Docker/Compose health check) and runs as UID 1001 with `no-new-privileges`. Secrets and local env files are excluded from the build context via `.dockerignore`.
- For a hosted Supabase project, edit `.env.docker` with the hosted URL/keys, set `NEXT_PUBLIC_SITE_URL` to the public HTTPS origin, set `NEXT_PUBLIC_DEMO_MODE=false`, then run `npm run docker:up`. The image can also be pushed to any container registry and run on a VPS/Kubernetes/container platform.
- **Self-hosting the backend:** the app expects Supabase Postgres + Auth + PostgREST + Storage. [docs/self-hosting.md](docs/self-hosting.md) covers the full-container self-hosted path using Supabase's official Docker Compose, migrations, SMTP and TLS/reverse-proxy notes. For managed hosting, see [docs/deployment.md](docs/deployment.md).

## Demo accounts

Seeding creates fictional people, articles, experiments, comments, votes and reports. All demo accounts use the password `DemoPass123!`.

| Role | Name | Email | Username |
| --- | --- | --- | --- |
| Admin | Marina Costa | `marina.costa@demo.local` | `marina_costa` |
| Moderator | Rafael Nogueira | `rafael.nogueira@demo.local` | `rafael_nogueira` |
| Member | Beatriz Almeida | `beatriz.almeida@demo.local` | `beatriz_almeida` |
| Member | Lucas Ferreira | `lucas.ferreira@demo.local` | `lucas_ferreira` |
| Member | Helena Ribeiro | `helena.ribeiro@demo.local` | `helena_ribeiro` |
| Member | Camila Duarte | `camila.duarte@demo.local` | `camila_duarte` |

When `NEXT_PUBLIC_DEMO_MODE=true`, the login page shows one-click buttons for admin, moderator and member roles. The same flag is checked server-side in the demo sign-in action; keep it `false` in production. Seeded content is labelled "Demonstração" and is fictional. The seed contains a single sensitive experiment left in the pending-review state so the moderation queue can be exercised; it is intentionally not visible in public feeds until an admin approves it. The seed script refuses to run when `NODE_ENV=production` or `VERCEL_ENV=production` unless `ALLOW_DEMO_SEED=true` is explicitly set.

## Environment variables

Copy `.env.example` for production values, or `.env.local.example` for local Supabase.

| Variable | Required | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | yes | Supabase project URL (local or hosted). |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | yes | Anon/publishable key used by the browser and server clients. |
| `SUPABASE_SERVICE_ROLE_KEY` | yes on the server | Service-role/secret key, used only by account deletion, seed, and tests. Never expose to the client. |
| `NEXT_PUBLIC_SITE_URL` | yes | Canonical origin without a trailing slash (e.g. `https://alinhamentobrasil.org`). Used for metadata, sitemap, citations, auth redirects. |
| `NEXT_PUBLIC_SITE_NAME` | recommended | Public brand name (defaults to Alinhamento Brasil). |
| `NEXT_PUBLIC_CONTACT_EMAIL` | recommended | Contact address used in legal documents and the footer; replaces `CONTACT_EMAIL_PLACEHOLDER`. |
| `NEXT_PUBLIC_DEMO_MODE` | no | Shows demo login buttons. Keep `false` in production. |
| `NEXT_PUBLIC_GITHUB_OAUTH_ENABLED` | no | Shows the GitHub OAuth button and enables `/auth/oauth` when `true`. Configure the provider in Supabase first. |
| `GITHUB_TOKEN` | no | Optional server-side token for GitHub REST metadata fetches. Use to avoid the unauthenticated 60 requests/hour/IP limit; use a fine-grained token with public read only. |
| `MAILPIT_URL` | tests only | Mailpit base URL for the E2E registration test; defaults to `http://127.0.0.1:54324`. |

`NEXT_PUBLIC_*` values are inlined at build time; set them before building/deploying. `.env.local` is gitignored; only `.env.example` and `.env.local.example` are committed.

## Database and seed

Migrations live in `supabase/migrations/` and are applied in order:

1. `20261214000000_core_schema.sql` — extensions, enums, domain tables (`profiles`, `user_roles`, `posts`, `articles`, `article_revisions`, `experiments`, `experiment_versions`, `experiment_repositories`, `article_experiments`, `tags`, `post_tags`, `votes`, `comments`, `reports`, `moderation_actions`), indexes, defaults, `updated_at` triggers.
2. `20261214000100_security_and_automation.sql` — auth profile trigger, account anonymization trigger, immutable revisions/versions, publication rules, repository-commit requirement and metadata-change versioning, counters, comment depth, Postgres rate limiting, column-level grants, RLS policies and admin RPCs, search RPCs, and storage buckets (`avatars`, `content`) with folder-scoped policies.
3. `20261214000200_public_read_api.sql` — public read RPCs (`public_post_cards`, `public_site_stats`, `public_community_members`, `public_category_counts`, `public_researcher_stats`) that apply visibility predicates even for staff, plus `generate_post_slug`.
4. `20261214000300_collaboration_foundations.sql` — Phase 2 schema/RLS foundations for `bookmarks`, `experiment_evaluations` and `experiment_relationships`; no Phase 1 UI or lineage writes.

The default read architecture is: **public reads through RPCs** (feeds, profiles stats, community lists) and **RLS-protected selects** for individual resources; writes go through cookie-bound Server Actions and enforced-by-database policies/triggers. Admin mutations go through `security definer` RPCs that re-check the caller's role and write audit rows.

Useful commands:

```powershell
npm run db:start
npm run db:reset        # recreate schema and apply all migrations
npm run db:seed         # seed demo data (requires clean database; refuses duplicates)
npm run db:setup        # start + reset + seed
npm run db:types        # optional: generate TypeScript types from the local schema
```

Resetting the database is destructive for local data; it is the expected workflow before re-running the E2E suite. For production use `supabase link`, `supabase db push` and **never** run the demo seed.

## Tests

| Suite | Command | Requirements | Covers |
| --- | --- | --- | --- |
| Unit | `npm test` | none (no network) | Slug/tag normalization, GitHub URL/commit/branch validation, BibTeX citations, image magic bytes, locale path switching, translation key parity and forbidden dotted keys, license label mapping, demo dataset invariants. |
| RLS/integration | `npm run test:rls` | local Supabase + `.env.local` | Ephemeral users and real JWT requests: cross-author edit attempts, profile and role escalation attempts, anonymous writes, self-votes, duplicate votes and vote changes, comment depth/counters, sensitive gating and moderator approval, repository commit requirement, experiment versioning, admin role RPC, and account deletion anonymization. |
| E2E | `npm run test:e2e` | local Supabase fresh seed + Mailpit + Playwright Chromium + running app (auto-started by Playwright config) | Visitor exploration/search/repository detail, language switching + mobile navigation, admin sensitive approval and report moderation, article publishing + voting/commenting by a second member, registration + email confirmation + profile editing + LGPD deletion. |

The E2E suite assumes a **freshly seeded demo database** (`npm run db:setup`) because it approves the seeded pending sensitive experiment and resolves the seeded report queue. It also registers a throwaway account and deletes it. If you run it repeatedly, reset and reseed first. See [docs/testing.md](docs/testing.md) for details and troubleshooting.

CI: `.github/workflows/ci.yml` runs lint, typecheck, unit tests and a production build on pushes and pull requests. RLS and Playwright suites need a live Supabase stack and are documented as a separate protected job in [docs/testing.md](docs/testing.md).

The Playwright browser is not installed by `npm install`; run `npx playwright install chromium` once. The registration test reads the confirmation link from Mailpit's API. The RLS suite creates isolated users, posts and reports and cleans up its auth users and posts afterwards; it does not rely on seeded accounts.

## Project structure

```text
.
├── AGENTS.md                  # Agent/contributor conventions (plus generated Next.js blocks)
├── CONTRIBUTING.md            # How to contribute, run checks and open PRs
├── SECURITY.md                # Private vulnerability reporting policy
├── Dockerfile                 # Multi-stage production image (Next.js standalone, non-root)
├── compose.yaml               # App container stack (point it at hosted/self-hosted Supabase)
├── compose.local.yaml         # Local overlay: joins the Supabase CLI Docker network
├── .env.docker.example        # Docker Compose environment template
├── .dockerignore
├── docs/                      # Architecture, deployment, self-hosting, security/moderation, testing, roadmap
├── messages/                  # pt-BR and en UI messages; legal/{pt-BR,en}.json documents
├── scripts/
│   ├── seed.ts                # Demo seed runner (live GitHub metadata, auth users, content)
│   └── seed-data.ts           # Fictional people, articles, experiments, comments, votes, reports
├── src/
│   ├── actions/               # Server Actions: auth, articles, experiments, social, profile, admin
│   ├── app/
│   │   ├── [locale]/(site)/   # Home, articles, experiments, people, search, settings, admin, legal, auth pages
│   │   ├── auth/              # OAuth/PKCE callback and optional GitHub OAuth start
│   │   ├── api/account/export # LGPD JSON export
│   │   ├── sitemap.ts, robots.ts
│   │   └── globals.css
│   ├── components/            # UI primitives, editors, cards, comments, admin nav, auth forms
│   ├── i18n/                  # Routing, request config, navigation helpers, locale switch path mapper
│   ├── lib/                   # Auth guards, Supabase clients, validation, GitHub helpers, citations, etc.
│   └── proxy.ts               # Next 16 middleware/proxy entry (Supabase session refresh + next-intl)
├── supabase/
│   ├── config.jsonc           # Local Supabase project config
│   ├── migrations/            # SQL schema, RLS, triggers, RPCs, buckets
│   └── seed.sql               # disabled (seed is TypeScript-driven)
├── tests/
│   ├── unit/                  # Vitest unit tests
│   ├── integration/           # RLS + trigger tests against local Supabase
│   └── e2e/                   # Playwright acceptance flows
├── playwright.config.ts
├── vercel.json                # gru1 (São Paulo) function region
├── next.config.ts             # next-intl plugin, standalone output, security headers, Tailwind/Turbopack
└── .github/workflows/         # CI: lint, typecheck, unit tests and production build
```

Localized route map (pt-BR at root; English under `/en`):

| Page | pt-BR | English |
| --- | --- | --- |
| Home | `/` | `/en` |
| Articles | `/artigos` | `/en/articles` |
| New / edit article | `/artigos/novo`, `/artigos/[slug]/editar` | `/en/articles/new`, `/en/articles/[slug]/edit` |
| Experiment | `/experimentos`, `/experimentos/[slug]` | `/en/experiments`, `/en/experiments/[slug]` |
| Profile | `/pessoas/[username]` | `/en/people/[username]` |
| Search | `/buscar` | `/en/search` |
| Auth | `/entrar`, `/cadastrar`, `/recuperar-senha`, `/redefinir-senha`, `/verificar-email` | `/en/login`, `/en/register`, … |
| Settings | `/configuracoes/perfil`, `/configuracoes/conta` | `/en/settings/profile`, `/en/settings/account` |
| Admin | `/admin`, `/admin/conteudo`, `/admin/denuncias`, `/admin/pessoas` | `/en/admin`, `/en/admin/content`, … |
| Legal | `/diretrizes`, `/privacidade`, `/termos` | `/en/guidelines`, `/en/privacy`, `/en/terms` |

## How the main flows work

- **Publishing an article.** The editor validates with Zod on the server, allocates a unique slug via `generate_post_slug` (checks hidden drafts too), inserts the post as draft, upserts tags, writes the article row, and publishes via a status update. Database triggers enforce slug immutability, reading-time calculation, publication timestamps, revision snapshots and rate limiting. Authors can save drafts, publish, edit (creating a new revision) and archive; they cannot self-feature, self-approve sensitive content, change counters or change roles.
- **Publishing a structured experiment.** The same post lifecycle plus an experiment record, optional repository record and linked articles. Repository URLs are validated as canonical public `https://github.com/owner/repo` URLs; branch defaults to the repository default branch and commits are resolved server-side at save time. Publishing an experiment that has a repository without a resolved commit is rejected by SQL. Published results/method/repository commit changes create a new immutable version; the detail view shows the current version.
- **Sensitive research.** Authors can mark an experiment as sensitive (e.g. red-teaming or dual-use content). Such experiments stay out of every public listing, search result, profile count and sitemap entry — even for staff and the author — until a moderator/admin approves them through `/admin/conteudo`. Approval is audited; editing the repository after approval resets approval. Public direct detail pages show a not-found state until approved.
- **Editing and versioning.** Article revisions are appended by trigger on insert/content change; experiment versions are appended on publication, published content changes and repository metadata changes. The public detail pages expose version numbers and citations; full revision/version history UI is a Phase 2 item.
- **Votes and comments.** Members can mark posts helpful/not helpful. Self-votes are rejected in SQL; one vote per member/post is enforced by primary key. Comments are one reply level deep, rate-limited, and maintain a denormalized count via trigger. Author deletion is anonymized rather than cascading content away.
- **Reports and moderation.** Signed-in members report posts or comments with a reason and optional details. Reports enter the admin queue; admins can archive/dismiss them, hide the reported comment or post (which also resolves the report), or moderate whole posts as hidden, removed or restored. Sensitive approval is a separate workflow. Reports are rate-limited; moderation writes an audit row. Members cannot access `/admin` (404) and admin RPCs re-check roles.
- **Search.** Postgres full-text search RPCs search published public posts (title, subtitle, summary, content, tags, repository names/descriptions) and people (name, username, affiliation, bio, interests), using explicit visibility predicates plus RLS. The public search page groups post and people results; header search and the mobile menu submit to it.
- **Account lifecycle.** Sign-up creates the auth user and the profile (via trigger). Confirmation links land on `/auth/callback`, which exchanges the PKCE code (or verifies a `token_hash` when templates are configured that way), then redirects to a safe `next` path. Settings let users update profile fields and avatar, export all their data as JSON, and delete their account after typing their username. Deletion removes the auth user; a database trigger anonymizes the profile while preserving authored research as "Conta removida" (no hard-delete cascade of public contributions).
- **Demo sign-in.** One-click demo buttons are only rendered when `NEXT_PUBLIC_DEMO_MODE=true`, and the server action refuses to run otherwise. Each demo account has a distinct role so admin/member/moderation paths can be tested immediately.

## Security, privacy and moderation

The detailed model is in [docs/security.md](docs/security.md); the key invariants:

- Roles live in `user_roles`, not on profiles. Column-level grants and RLS prevent members from writing roles, counters, publication/feature flags, moderation states, sensitive approvals or version snapshots. Promotion/resolution goes through `security definer` RPCs that assert the caller's role.
- Every public read is limited by RLS or public RPC predicates. Sensitive experiments pending approval are excluded from public feeds, search, profiles, sitemap and even staff/public RPCs; staff inspect them through admin pages. Direct access without approval returns not-found.
- The browser never talks directly to Supabase for writes. Server Actions use the cookie-bound client; the database re-checks every rule. The service-role key appears only in server-only modules (account deletion/export, seed, tests) and is never shipped to the browser.
- Markdown rendering has raw HTML disabled; no user-submitted HTML, scripts or repo code are executed server-side or client-side. External links in rendered content are normal Markdown links; the UI clearly warns that repository instructions are untrusted.
- Avatar uploads are validated by content type, magic bytes (JPEG/PNG/WebP only, no SVG), size (2 MB), and storage path ownership policies. Other buckets/policies exist for future content image uploads.
- Postgres triggers enforce write rate limits per user: posts 20/hour, comments 30/10 minutes, reports 10/hour, votes 120/hour. Auth also benefits from Supabase Auth's own rate limits.
- Account data controls: `/configuracoes/conta` exposes a JSON export and username-confirmed deletion. Privacy policy and guidelines are localized and use a configurable contact address. Deletion anonymizes the profile and retains research contributions labelled "Conta removida"; audit and moderation records are retained for integrity.
- Security headers (frame options, content-type options, referrer policy, permissions policy, HSTS in production) are set in `next.config.ts`. Supabase cookies are `SameSite=Lax` via the SSR client. `NEXT_PUBLIC_SITE_URL` and auth redirect allow-lists must be configured for production.

See [docs/moderation.md](docs/moderation.md) for the community guidelines summary, report reasons, sensitive-content workflow and moderator playbook.

## Deployment

### Current public deployment

- **App:** <https://ai-alignment-brazil.vercel.app> — Vercel team FG; functions in `gru1` (São Paulo) via [`vercel.json`](vercel.json).
- **Backend:** Supabase Cloud project in **`us-east-1`**. The project was created in US East; for lower latency and data residency with a Brazilian audience, create a replacement project in `sa-east-1` and point the Vercel env vars at it (the app has no region-specific code).
- **State:** production launched clean (no demo seed/fictional content and no demo accounts); the admin account is the maintainer's. The local seed is still available for development and the public demo screenshots above.
- **Public contact:** `felipe.g.datascience@gmail.com` (used in the footer contact link and all legal pages; set via `NEXT_PUBLIC_CONTACT_EMAIL`).
- **Auth:** GitHub OAuth is enabled and tested end-to-end: GitHub OAuth App **Alinhamento Brasil** (owner FG-SC), callback `https://kdiwvalygfhiyaaxkvvz.supabase.co/auth/v1/callback`, Supabase GitHub provider enabled, and `NEXT_PUBLIC_GITHUB_OAUTH_ENABLED=true` on Vercel. The maintainer's admin account is linked to GitHub user `FG-SC`; signing in with GitHub lands on the same account and preserves the admin role. Email/password sign-in remains available.
- **Email:** custom SMTP is configured (Gmail SMTP with an app password; sender `felipe.g.datascience@gmail.com`, sender name `Alinhamento Brasil`), and email confirmation is required for new email/password accounts (`mailer_autoconfirm=false`). Confirmation and recovery emails use localized token-hash templates versioned in [`docs/email-templates/`](docs/email-templates/README.md) and tested end-to-end from a fresh browser session; Supabase's email rate limit is set to 30/hour. Gmail is a pragmatic MVP relay while there is no custom domain: for scale and branding, migrate to a dedicated provider (Resend/SES/Postmark) on a verified domain with SPF/DKIM/DMARC. GitHub OAuth sign-in does not depend on email delivery.
- **Auto-deploy:** connected. Vercel Git integration is linked to `FG-SC/ai-alignment-brazil` (production branch `main`), with the GitHub Login Connection configured and the Vercel GitHub App installed for this repository only. Pushes to `main` trigger production deployments; pull requests trigger preview deployments. Manual deploys remain available: `npx vercel deploy --prod --yes`.

The generic managed-deployment path:

1. Create a Supabase project in **South America (São Paulo), `sa-east-1`**; run `supabase link` + `supabase db push`; verify storage buckets and auth settings.
2. Configure a **custom SMTP** provider in Supabase Auth (the built-in SMTP is for local development and not suitable for production deliverability), sender domain (SPF/DKIM/DMARC), auth redirect URLs, and production email templates.
3. Deploy to Vercel with the repo root, set env vars (`NEXT_PUBLIC_*`, `SUPABASE_SERVICE_ROLE_KEY`, optional `GITHUB_TOKEN`), and keep `NEXT_PUBLIC_DEMO_MODE=false`. `vercel.json` pins functions to **`gru1` (São Paulo)** so compute sits close to Supabase. Set the production domain and update `NEXT_PUBLIC_SITE_URL`, Supabase Site URL and redirect allow-list.
4. Enable GitHub OAuth only if desired; set `NEXT_PUBLIC_GITHUB_OAUTH_ENABLED=true` and configure the provider/callback in Supabase.
5. Do not run the demo seed in production. Run migrations and verification (build, smoke tests, RLS tests if using a staging project).

Full step-by-step instructions, production checklist, email-template snippets for localized cross-device confirmation, backups and monitoring are in [docs/deployment.md](docs/deployment.md).

## Documentation

- [Architecture](docs/architecture.md) — routes, components, data model, read/write paths, RLS and RPC model, versioning, search, i18n, rendering pipeline.
- [Security and privacy](docs/security.md) — threat model, authorization matrix, rate limits, uploads, secrets, LGPD, residual risks.
- [Moderation](docs/moderation.md) — community rules, sensitive research, reports, admin actions and audit.
- [Deployment](docs/deployment.md) — Supabase/Vercel provisioning, SMTP, OAuth, envs, migrations, go-live checklist, localization of auth emails.
- [Auth email templates](docs/email-templates/README.md) — versioned localized token-hash templates for confirmation and recovery, plus testing and cache notes.
- [Self-hosting with Docker](docs/self-hosting.md) — full-container operation with the app image and the official Supabase stack, TLS, backups and trade-offs.
- [Contributing](CONTRIBUTING.md) · [Security policy](SECURITY.md) — how to contribute and report vulnerabilities privately.
- [Testing](docs/testing.md) — how to run and extend unit, RLS and E2E tests; E2E prerequisites and reset guidance.
- [Roadmap](docs/roadmap.md) — Phase 2/3 scope and the foundations already present.
- [AGENTS.md](AGENTS.md) — repository conventions for coding agents and contributors.

## License

The source code in this repository is licensed under the [MIT License](LICENSE) (Copyright © 2026 Felipe Gabriel / FG-SC). Contributions are accepted under the same license. Seeded demonstration content is fictional and each article/experiment declares its own content license (e.g., CC BY 4.0); third-party GitHub repository metadata and linked repositories remain the property of their respective owners. Community guidelines, privacy policy and terms are operational documents and should be reviewed for your deployment.

## Known limitations and next steps

- **Email delivery is still on a Gmail relay.** Confirmation and recovery emails are localized, token-hash based and tested across browser sessions, but production currently sends through Gmail SMTP with an app password because there is no custom domain. Move to a dedicated provider (Resend/SES/Postmark) with a verified sending domain and SPF/DKIM/DMARC before scale; the local stack uses Mailpit. The remaining Supabase notification templates (email change, magic link, reauthentication, security notifications) still use Supabase defaults.
- **Supabase caches compiled email templates.** Changes to templates can take up to about ten minutes to appear; check Auth Logs for template parse errors, which make GoTrue fall back to its built-in template. The live templates are versioned in [`docs/email-templates/`](docs/email-templates/README.md); Supabase configuration remains the source of truth at runtime.
- **No guidelines CMS.** Guidelines/privacy/terms are localized files in `messages/legal/`, versioned with code. Changing them requires a deploy. A small admin-managed legal page table would be a natural Phase 1.5 addition.
- **Phase 2 features exist as schema only**: bookmarks, structured evaluations, replication/lineage relationships. No UI, writes or moderation flows are exposed for lineage yet.
- **Media.** Only avatars can be uploaded. Article cover images are external URLs. The `content` bucket/policies are groundwork for future uploads.
- **Search.** Postgres full-text search is intentionally simple and exact-language; no external search engine, typo tolerance or cross-language semantic search. Sitemap reads at most 50 posts and will need pagination as the catalogue grows.
- **Observability.** No analytics/error-tracking integration is bundled. Add Vercel/Supabase logs and a privacy-respecting error tracker before launch.
- **Demo content.** The seeded people, articles, experiments, comments and reports are fictional and labelled as such; repository metadata, however, comes from real public GitHub repositories and is shown for demonstration. Review and replace demo content before a real public launch.
