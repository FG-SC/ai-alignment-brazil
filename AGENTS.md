<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Project: Alinhamento Brasil

Open infrastructure for the Brazilian AI Alignment / AI Safety community. Next.js 16 (App Router, Turbopack) + React 19 + TypeScript + Tailwind v4 + next-intl + Supabase/Postgres (RLS). Portuguese (pt-BR) is the default locale; English is served under `/en`. Product name, contact email and site URL are configurable through env vars.

### Commands

- `npm run dev` — dev server at http://localhost:3000 (requires local Supabase).
- `npm run db:setup` — start local Supabase, apply migrations, seed demo data.
- `npm run db:reset` / `npm run db:seed` — reset schema + reseed, or seed only.
- `npm run typecheck`, `npm run lint`, `npm test` (unit), `npm run test:rls` (local Supabase required), `npm run test:e2e` (Playwright; run after `npm run db:setup`).
- `npm run build` — production build (Next.js `output: 'standalone'`). See `README.md` and `docs/` for deployment.
- `npm run docker:local:up` — build/start the app container on the Supabase CLI Docker network (`compose.yaml` + `compose.local.yaml`). `npm run docker:up` is the base compose for hosted/self-hosted Supabase. `GET /api/health` is the container health endpoint.
- `.github/workflows/ci.yml` runs lint, typecheck, unit tests and a production build on pushes/PRs; RLS/E2E are separate (see `docs/testing.md`).

### Architecture rules

- Public reads go through the RPCs in `supabase/migrations/*_public_read_api.sql` or RLS-protected selects. Public listings must filter through `app_private.post_is_public()` even for staff, so pending sensitive content never leaks into feeds.
- Roles live only in `user_roles`; never add a role column to profiles and never let authors write roles, counters, versions, featured flags, moderation status, or sensitive approvals.
- RLS helpers and triggers live in `app_private`. Server actions use the cookie-bound client and the database is the final authority; never gate security only in React/server-action code. Admin actions use the vetted RPCs and still verify the role server-side.
- `SUPABASE_SERVICE_ROLE_KEY` is server-only (account deletion, seed, tests). Never import it into client components. No service-role bypass for normal reads/writes.
- Markdown is stored as source and rendered by `react-markdown` with raw HTML disabled. Never enable `rehype-raw` on user content. KaTeX CSS is imported globally.
- Uploads are limited to raster avatars (JPEG/PNG/WebP, 2 MB) with magic-byte checks and storage policies; SVG is not accepted.
- Public read/write contracts (column grants, RLS policies, triggers, RPC signatures) are defined in SQL migrations. Add new migrations rather than rewriting already-applied ones. Migration files currently end in `_core_schema`, `_security_and_automation`, `_public_read_api`, `_collaboration_foundations`.
- Phase 2 foundations (`bookmarks`, `experiment_evaluations`, `experiment_relationships`) exist in schema only; do not expose them in the Phase 1 UI without a product decision.

### App conventions

- i18n: root-params `next-intl` API, `localePrefix: 'as-needed'`, localized pathnames in `src/i18n/routing.ts`. Use `Link`/`redirect`/`getPathname` from `@/i18n/navigation` and `switchLocalePath` for the locale switcher. Add keys to both `messages/pt-BR.json` and `messages/en.json`; keep legal content in `messages/legal/*`.
- **Message keys must not contain dots** (e.g. license codes are mapped to camelCase labels via `LICENSE_LABEL_KEYS`). Use translation keys as custom Zod messages in `src/lib/validation.ts`.
- Server Actions return `ActionState` (`{ok, error, fieldErrors}`) and revalidate paths. Use `useServerActionForm` instead of `<form action={...}>` for forms whose fields must survive validation/database errors (article/experiment editors, profile). Other forms can use useActionState directly.
- Creating a post: `INSERT` without `RETURNING` and read the row back by slug (see `src/actions/articles.ts` and `experiments.ts`). PostgREST `INSERT ... RETURNING` is checked against the SELECT policy before `can_read_post()` sees the new draft.
- `experiment_repositories` hangs off `experiments`, not directly off `posts`: fetch repository data in a separate query instead of embedding it from `posts`.
- Vote writes: explicit insert/update/delete (no upsert); `votes` has column-limited grants and upsert's ON CONFLICT path requires extra privileges. The UI shows helpful/not helpful; self-votes are blocked by SQL.
- Comments have one reply level; comments are archived/moderation-hidden rather than hard-deleted. Report + moderation flows live in `src/actions/social.ts` and `src/actions/admin.ts`.
- URLs use human-readable localized paths; SEO metadata, citation BibTeX, sitemap and robots are built server-side. `proxy.ts` is the Next 16 middleware entry and must refresh Supabase cookies before page rendering.
- Auth route redirects must use `getSiteOrigin()` from `src/lib/urls-server.ts` (canonical `NEXT_PUBLIC_SITE_URL`, then forwarded/host headers), **not** `request.nextUrl.origin`: in standalone/container builds with `HOSTNAME=0.0.0.0`, the latter resolves to `http://0.0.0.0:3000` and breaks browser redirects (`ERR_ADDRESS_INVALID`). Keep `NEXT_PUBLIC_SITE_URL` accurate in containers/Vercel.
- `NEXT_PUBLIC_*` values are build-time inlined; `Dockerfile` takes them as build args and `compose.yaml` passes them from `.env.docker`. `SUPABASE_SERVICE_ROLE_KEY`/`GITHUB_TOKEN` are runtime-only. The compose local overlay joins `supabase_network_<project_id>` and uses `http://kong:8000`; hosted/self-hosted compose uses the public Supabase URL.
- `NEXT_PUBLIC_DEMO_MODE=true` shows one-click demo accounts and is gated server-side too; keep it false in production. Demo users/content carry `is_demo` and seeded content is fictional.
- Account deletion anonymizes the profile and keeps authored research ("Conta removida"); export is `/api/account/export`. Never hard-delete authored research on account deletion without a product/legal decision.
- Tests: unit tests must stay independent of network; RLS integration tests create ephemeral users and clean up; Playwright E2E assumes freshly seeded demo data (`npm run db:setup`) because the admin flow approves the seeded pending sensitive experiment and resolves seeded reports. Mailpit (port 54324) is used by the registration E2E test.

### Known sharp edges

- Auth email templates in local Supabase default to English and use PKCE confirmation links; see `docs/deployment.md` for custom SMTP and the token-hash template recommendation for cross-device email confirmation.
- `npm run test:rls` must be run with local Supabase up and `.env.local` loaded; it mutates only its own ephemeral rows.
- The public read RPC `public_post_cards` caps `p_limit`; sitemap reads up to 50 posts. If the catalogue grows, paginate sitemap generation.
