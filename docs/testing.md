# Testing guide

The project uses three complementary layers:

| Layer | Tool | Command | Needs |
| --- | --- | --- | --- |
| Unit and static contract checks | Vitest (node) | `npm test` | Node only; no network or database |
| Authorization, RLS and triggers | Vitest + Supabase JS against real Postgres | `npm run test:rls` | Local Supabase running + `.env.local` |
| Browser acceptance flows | Playwright (Chromium) | `npm run test:e2e` | Freshly seeded local Supabase, Mailpit, app port 3000, Playwright Chromium |

Additional static checks: `npm run typecheck`, `npm run lint`, `npm run build`.

## Unit tests

```bash
npm test          # one run
npm run test:watch
```

Location: `tests/unit/`. Config: `vitest.config.mts`. They cover:

- slug and tag normalization, including Portuguese accents and deduplication;
- GitHub URL validation (HTTPS only, `github.com`, no embedded credentials/queries/extra segments), commit normalization and branch-name rules;
- BibTeX generation for articles and experiments (version, commit, repository);
- raster image magic-byte detection (JPEG/PNG/WebP) and rejection of SVG/HTML;
- localized path switch for static, dynamic, root and alternate-locale paths;
- translation integrity: pt-BR/en key parity for UI messages and legal documents, no dotted message keys, license label mapping, legal placeholder presence and absence of raw template braces;
- demo dataset invariants: volumes (6 people, 6 articles, 9 experiments with 1 sensitive, 2 reports, comments and votes), unique slugs/usernames, real GitHub URLs, no self-votes, valid cross-references, research-category coverage.

Add unit tests when you change pure helpers, validation schemas, routing maps, message loading or seed data. Unit tests must remain hermetic.

## RLS, trigger and authorization tests

```bash
# 1. local stack + migrations + seed (seed optional for this suite)
npm run db:setup
# 2. run the suite
npm run test:rls
```

Location: `tests/integration/rls.test.ts`. Config: `vitest.integration.config.mts`. `.env.local` supplies the Supabase URL, anon key and service-role key.

How it works:

- `beforeAll` creates ephemeral auth users via the Admin API (one author, one other member, one moderator, one admin). Each signs in through the anon client so requests carry real JWT claims; actual RLS/grants/triggers apply. A test article is created and published inside the suite.
- The suite tests the database, not the UI, so it doesn't rely on seeded demo accounts or content. It does need the migrations applied and `SUPABASE_SERVICE_ROLE_KEY` for user setup/cleanup and out-of-band assertions.
- Tests cover:
  - immutable article revisions on insert/edit;
  - author self-profile updates; cross-user content/profile edits blocked; forged article insert against another author's post blocked;
  - direct role writes blocked; admin RPC called by a member rejected;
  - anonymous post inserts blocked;
  - publication + voting: first vote counts, duplicate vote rejected, self-vote rejected, vote change updates counters;
  - comments from members allowed, anonymous blocked, one-level depth enforced, reply count maintained;
  - sensitive experiment hidden from anon/member, visible to author/staff, moderator approval makes it public;
  - repository commit required before publishing, publish with commit succeeds, published experiment content changes create version 2, forged edits by another member don't create versions;
  - admin role assignment through the vetted RPC (the last-admin guard is implemented but not yet covered by an automated test; add one if you extend role management);
  - account deletion triggers anonymization while retaining authored posts (content preserved, profile personal fields cleared, auth user gone).
- After the suite, created auth users are deleted and test posts removed. Anonymized profile rows may remain (the trigger retains them by design); local resets clear them. No seeded content is intentionally modified by this suite.

Running against staging: copy staging URL/keys into `.env.local`, run `npm run test:rls`, then restore local values. The suite creates and deletes ephemeral users/posts; never point it at production without understanding those side effects. For a shared staging project, use a disposable project or clean up anonymized profiles separately.

If the suite fails at startup, check that Supabase is running, `.env.local` has the local URL/keys, and migrations are applied (`npm run db:reset`).

## E2E tests

Prerequisites:

```bash
npm run db:setup                  # fresh seed: pending sensitive experiment + 2 open reports
npx playwright install chromium   # once per machine
npm run dev                       # or let Playwright start it for you
```

Run:

```bash
npm run test:e2e
```

Playwright config (`playwright.config.ts`) starts `npm run dev` if port 3000 is not already serving, reuses an existing dev server, runs one worker/one project (Chromium, desktop 1440×1000, pt-BR locale, America/Sao_Paulo timezone), and captures trace/screenshot on failure. The e2e test directory is `tests/e2e/`.

Test order and data assumptions:

1. **Visitors can explore research, repository metadata and search** — read-only smoke through the home page, an article (KaTeX, citation), an experiment (GitHub link, security warning, commit), search, and a category filter.
2. **Language switch and mobile navigation** — PT article → `/en/articles/...` → back; 390px viewport, no horizontal overflow, mobile menu navigation.
3. **Administrators review sensitive research and reports** — logs in with the demo admin, approves the seeded pending sensitive experiment, archives one seeded report, hides the other reported comment. **Requires the seeded pending item and both reports**, so reruns need a fresh seed.
4. **A member publishes an article and another member votes and comments** — creates a uniquely titled article as Beatriz, signs out, signs in as Helena via the form, votes helpful and comments; the vote helper verifies `aria-pressed` toggles and persistence after server revalidation.
5. **A new account verifies email, edits its profile and deletes itself under LGPD** — creates a unique account, reads the confirmation link from Mailpit's API (`MAILPIT_URL`, default `http://127.0.0.1:54324`), confirms, edits the bio, and deletes the account after typing its username; verifies the redirect and that the old credentials can no longer sign in.

Because the admin test consumes seeded state and other tests create content/users, the suite is **not idempotent**. Always reset and reseed before a full run:

```bash
npm run db:reset && npm run db:seed
npm run test:e2e
# optionally reset again to leave the demo pristine:
npm run db:reset && npm run db:seed
```

For local iteration:

```bash
npx playwright test -g "a member publishes"    # one test
npx playwright test --headed
npx playwright test --debug
npx playwright show-trace test-results/.../trace.zip
```

Mailpit must be reachable; check `http://127.0.0.1:54324` in a browser. If your project uses different Supabase ports or email testing service, set `MAILPIT_URL` (and matching `.env.local` keys) accordingly.

If Playwright cannot launch Chromium, run `npx playwright install chromium`. If your GPU/driver has issues in headless mode, try `--headed` or run in WSL/CI. Output folders (`test-results/`, `playwright-report/`, `tests/artifacts/`) are gitignored.

## Manual acceptance checklist

Useful for a release candidate, especially after auth/email/RLS changes:

- [ ] Visitor: browse home, listings, filters, pagination, search, profiles without signing in; no dead links/footer legal pages.
- [ ] Auth: register → confirmation email → confirm → logged in; unconfirmed sign-in shows clear error; resend; forgot/reset; login/logout; optional GitHub OAuth.
- [ ] Member: save/publish/edit/archive article; draft preview; tags; link experiments; write math/code/tables; citation dialog; report content.
- [ ] Experiments: publish with real repository (commit resolved automatically, branch default), commit pinning, repository metadata (stars/license), version badge, install instructions, linked articles, sensitive flag and pending state.
- [ ] Community: vote toggle, change vote, comment, reply, delete own comment, report post/comment.
- [ ] Profile: edit fields, upload avatar (and reject SVG/oversized), view own drafts/pending-sensitive/archived; export data; account deletion.
- [ ] Moderation: moderator sees queues but not admin-only controls; admin approves/revokes sensitive, features/unfeatures, hides/restores/removes posts, hides reported content, archives reports, changes roles; last-admin guard; audit rows written.
- [ ] i18n: PT ↔ EN paths, validation/errors in both locales, legal pages and contact placeholder.
- [ ] Responsive: 360/390/768/1024/1440 widths; keyboard navigation; focus states; dialogs; skip link; no horizontal overflow.
- [ ] SEO: canonical URLs, Open Graph tags, noindex on private/editor/admin pages, sitemap excludes drafts/pending, robots blocks private paths.
- [ ] Security: headers, cookie flags, service key not in client bundle/env, Markdown raw HTML disabled, XSS probes in title/bio/repo/comment content, rate limits, RLS suite on staging.

## CI

The repository ships a basic GitHub Actions workflow at `.github/workflows/ci.yml`:

1. `npm ci`
2. `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` with placeholder `NEXT_PUBLIC_*` values (the build needs no database; all content routes are dynamic and the sitemap is generated at request time).

The workflow does **not** include `npm run test:rls` or `npm run test:e2e`, because they need a live Supabase stack, Mailpit and seeded state. Recommended additions for a production-grade pipeline:

1. A separate protected job with Docker + Supabase CLI + Playwright for `npm run test:rls` and `npm run test:e2e` against a fresh seed; cache Playwright browsers and Supabase images.
2. Run E2E against a Vercel preview/staging deployment before production promotion, using a separate staging Supabase project for RLS tests.
3. Require the quality job and (once added) the RLS/E2E job as branch protection checks on `main`.

Keep the unit/build job hermetic; never connect CI integration/E2E jobs to the production database. The workflow's placeholder anon key is not a real secret and is never used to connect anywhere.

## Known coverage gaps

- No automated visual regression or accessibility (axe) checks; the mobile no-overflow check is the only viewport assertion.
- No load/performance, penetration, or fuzzing tests. RLS tests cover the primary authorization matrix and key triggers, not every possible SQL edge case or every storage policy.
- Email template localization/cross-device token-hash verification is documented but not exercised by automated tests (the E2E uses default local templates).
- Last-admin demotion/deletion and some admin RPC error paths are implemented but should get dedicated tests if role management changes.
- External link/GitHub API failures during live experiment saves are manually tested; the E2E suite avoids network-dependent GitHub saves by relying on seeded repository metadata.
- No test for the optional GitHub OAuth flow (requires provider credentials).
