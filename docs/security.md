# Security, privacy and trust model

This document describes the Phase 1 security model, the LGPD-oriented privacy controls, and the residual risks that should be addressed before a high-profile public launch. The community rules and moderation playbook are in [moderation.md](moderation.md).

## Design principles

1. **The database is the authority.** Server Actions, pages and React guards improve UX, but RLS, column-level grants, constraints, triggers and `security definer` RPCs decide what a caller may read or write.
2. **Least privilege by default.** The browser never writes directly to Supabase. Members can edit only their own content and a whitelist of profile fields. Roles live in a separate table. Counters, versions, featured flags, moderation states and sensitive approvals are not writable by members. The service-role key is used only by account deletion, seed and tests.
3. **Separate visibility layers.** "Can read this row" and "may appear in a public list" are different predicates. Public RPCs never show unapproved sensitive research or drafts, even to staff. Staff use admin pages for review.
4. **Provenance is enforced by data.** Revisions, experiment versions, repository commits and publication timestamps are trigger-written and immutable; citation and moderation rely on them.
5. **Untrusted content stays untrusted.** Markdown raw HTML is disabled; no repository code is cloned or executed; installation instructions are presented with an explicit warning; external links are normal links.
6. **Abuse is constrained at multiple layers.** Authenticated-only writes, unique constraints, self-vote prevention, one-level comments, tag caps, Postgres rate limits, report review and audit logging.
7. **Privacy by design.** Minimal public profile data, private bookmarks (Phase 2), configurable retention/anonymization on account deletion, JSON export, and no analytics/trackers bundled by default.

## Roles and authorization matrix

| Capability | Visitor | Member | Author (own content) | Moderator | Admin |
| --- | --- | --- | --- | --- | --- |
| Read published public articles/experiments/comments/profiles | yes | yes | yes | yes | yes |
| Search public content and people | yes | yes | yes | yes | yes |
| Read own draft/archived content and pending sensitive research | no | own only | own only | yes (RLS) | yes (RLS) |
| See pending sensitive items in public feeds/search/sitemap | never (public RPC predicates exclude them) | never | never | never (public RPCs exclude them; admin page shows the queue) | never in public RPCs; admin page shows the queue |
| Register / login / recover password | yes | yes | yes | yes | yes |
| Vote, comment, report, update own profile/avatar, export/delete own account | no | yes | yes | yes | yes |
| Create/edit/publish/archive own articles and experiments | no | yes | yes | yes | yes |
| Report content | no | yes | yes | yes | yes |
| Feature/unfeature posts | no | no | no | no | yes |
| Review sensitive experiments | no | no | no | yes | yes |
| Open `/admin` | 404 | 404 | 404 | yes | yes |
| Resolve reports / hide content / moderate posts | no | no | no | yes | yes |
| Change roles | no | no | no | no | yes (last-admin guard) |
| Use `SUPABASE_SERVICE_ROLE_KEY` | server internals only | — | — | — | — |

Moderators and admins are staff for visibility and `/admin`; role management and feature/unfeature are admin-only (the admin people page and feature controls check for admin; `admin_set_role` and `admin_set_featured` also check for admin in SQL). Report/content moderation and sensitive approval are available to all staff. The last-admin guard prevents demoting or deleting the only admin account.

### Column and table grants

Examples of what members can write directly through the authenticated API:

- `profiles`: only `username, display_name, avatar_url, bio, location, affiliation, research_interests, github_url, website_url, linkedin_url`; never `id`, `user_id`, `is_demo`, or deletion fields.
- `posts`: insert only `kind, author_id, slug, title, language, status`; update only `title, language, status` for own posts. Publication date, counters, featured/moderation/sensitive fields are not grantable.
- `articles`: update only content/metadata columns (`subtitle, content_markdown, cover_image_url, license, reading_minutes`); never `post_id`.
- `experiments`: update only structured content/approval-free fields; never `post_id`, `sensitive`, `sensitive_approved_at`, `sensitive_approved_by`.
- `experiment_repositories`: update only repository fields; triggers handle versioning/sensitive reset; commit pinning enforced on publish.
- `votes`: insert `(post_id, profile_id, value)`, update only `value`, delete own.
- `comments`: insert body/post/parent/author; update only `body`/`deleted_at` for own comments; moderation status is RPC-only.
- `reports` and `moderation_actions`: no UPDATE table privileges for members; report resolution and moderation use RPCs; members can read their own reports only.
- `user_roles`, `article_revisions`, `experiment_versions`, `tags` (writes through server actions are constrained by policy/grants): read-only where appropriate; role, revision and version writes are not available directly.
- `bookmarks`, `experiment_evaluations`: Phase 2 schema; owner-scoped RLS; no Phase 1 UI. `experiment_relationships` is select-only.
- Storage: `avatars` and `content` allow public reads and only folder-scoped writes (`auth.uid()` folder). Avatar objects are limited to image MIME types and 2 MB in the bucket policies.

Non-negotiable write paths:

- Public read RPCs are `security invoker`. They apply `app_private.post_is_public(...)` / comment visibility predicates in addition to RLS. This keeps counts and feeds consistent for every viewer and prevents pending sensitive research from leaking into any public surface, including when a staff member browses a public page.
- Only `generate_post_slug` and the admin RPCs (plus trigger helpers in `app_private`) are `security definer`, all with `set search_path = ''` and fully qualified names. Admin RPCs call `app_private.is_staff()` / `is_admin()` and `current_profile_id()` which derive identity from `auth.uid()` and the separate role table; they do not trust arguments for identity.
- Direct `INSERT ... RETURNING` on posts is intentionally avoided in actions because RLS SELECT is evaluated before the helper can see a new draft row. See `docs/architecture.md` and `AGENTS.md`.

## Authentication

- Email/password via Supabase Auth; passwords are hashed by GoTrue. Minimum length is enforced in the sign-up/reset forms and by Supabase's password policy defaults. Users must confirm their email before the account is considered fully onboarded; unconfirmed sign-in is mapped to a clear message, and the verify-email page offers a resend action.
- Email confirmation and recovery use `emailRedirectTo=/auth/callback?next=...`; the callback validates `next` with `isSafeNextPath` (localized root-relative paths only, no protocol/host), accepts either a PKCE `code` or `token_hash` + `type`, and redirects. `token_hash` support is already present for deployments that switch to token-hash email templates.
- Optional GitHub OAuth is hidden unless `NEXT_PUBLIC_GITHUB_OAUTH_ENABLED=true`; the start route is server-side and only enabled with that flag; PKCE redirect goes through the same callback. Provider credentials and redirect allow-list live in Supabase.
- Session cookies are managed by `@supabase/ssr` with `SameSite=Lax` and a 400-day max age; the Next.js proxy refreshes them on requests. We do not set a tighter cookie policy or `HttpOnly` in Phase 1 (`@supabase/ssr` defaults are browser-readable), so XSS prevention is important. No raw HTML is rendered from user content.
- Demo mode: `NEXT_PUBLIC_DEMO_MODE=true` shows one-click demo accounts with a known password. The server action that performs demo sign-in independently checks the flag. Never enable demo mode on a public production deployment with real users. Seeded content is fictional; the demo accounts should be removed or blocked before launch.
- No MFA/2FA and no social providers other than optional GitHub in Phase 1. Admins should enable MFA or SSO at the Supabase/Vercel level where available, and use a dedicated admin account.

## Content integrity and XSS

- Article content, experiment fields, comments and profiles are rendered by React (escaped by default). Markdown is rendered by `react-markdown` with `remark-gfm`, `remark-math` and `rehype-katex`/`rehype-highlight`; raw HTML (`rehype-raw`) is **not** enabled. Scripts, event handlers, iframes and arbitrary HTML in Markdown are treated as text or stripped by the renderer rather than executed.
- URLs in Markdown go through React Markdown's default URL transform; repository URLs and profile links are validated/normalized server-side; citation and external links open safely. Unsafe schemes should remain blocked by the renderer and by server validation. Before enabling any new Markdown plugin or user-provided HTML/embed, threat-model it first.
- JSON-LD/structured data and Open Graph metadata are generated from trusted/escaped values by Next.js, not raw user strings concatenated into HTML.
- No HTML from Supabase or GitHub is rendered directly. Repository descriptions/install instructions are Markdown sanitized as above; repository metadata is public data and untrusted for display/formatting.
- No repository code is cloned, installed or executed by the platform. Installation instructions are shown as Markdown/code with an explicit warning that running external code is at the user's risk and should not be done with credentials or sensitive data.
- The Content Security Policy is not configured in Phase 1; see Residual risks.

## Uploads

- Only avatars can be uploaded in Phase 1. The action accepts JPEG/PNG/WebP only (no SVG/GIF), checks `File` type and magic bytes, enforces a 2 MB limit, generates a randomized filename, and writes to `${auth.uid()}/...`. Storage policies restrict writes to the authenticated user's folder and public reads to the buckets.
- Client-side MIME type is not trusted; magic-byte verification happens server-side. Uploaded images are served from Supabase Storage public URLs; no image re-encoding/resizing pipeline exists in Phase 1 (a production hardening item if untrusted images are a concern).
- The `content` bucket exists with similar constraints for future content imagery; no Phase 1 upload path writes to it.
- Filenames are never used as paths; repository install instructions and external cover image URLs are not fetched by the server.

## Rate limiting and anti-abuse

- Postgres triggers consume per-user sliding-window limits: posts 20/hour, comments 30/10 minutes, reports 10/hour, votes 120/hour. Rejections surface as friendly translated errors; the DB applies the limit regardless of the client path.
- Votes: composite PK prevents duplicate votes; `can_vote()` blocks self-votes and voting on non-public content; explicit update/delete avoids upsert privilege requirements.
- Comments: one reply level (depth 0 for top-level, 1 for replies), parent/post consistency trigger, soft-delete/hide, count triggers.
- Tags: at most five per post; label deduplication by slug; tag guard trigger.
- Reports: reasons validated; reporters cannot read others' reports; admins resolve/hide with audit; `moderation_actions` records the actor and target.
- Login/registration/recovery rely on Supabase Auth rate limits and email confirmation; add a CAPTCHA/Turnstile or WAF rate-limit rule before high-traffic public launch if abuse appears.
- There is no content-length-based spam ML, no image moderation, no URL reputation scanning and no new-account posting quarantine; moderation is human-driven in Phase 1.
- Rate-limit rows accumulate; add a scheduled cleanup job or adapt the helper to periodic cleanup in Phase 2.

## Moderation and sensitive research

- Community guidelines (pt-BR/English) define prohibited content, research integrity, sensitive research and responsible disclosure, comment/vote/report expectations and platform vulnerability reporting.
- Sensitive experiments stay pending until a moderator/admin explicitly approves them; pending items do not appear in public feeds, search, sitemap or public counts. Editing repository metadata after approval resets approval; moderators can revoke approval.
- Reviewers should assess dual-use risk, redaction level and whether the author documented responsible disclosure to affected providers. There is no automated risk classifier; decisions are human and auditable. See [moderation.md](moderation.md).
- Reports are visible to moderators/admins; reporters' identities are not shown publicly or to reported users. Moderation actions are recorded in `moderation_actions` (moderator, target, action, notes, timestamp); there is no admin UI for browsing the audit log in Phase 1 (staff can query it via the database/Studio).
- Account suspension/ban functionality is not implemented in Phase 1; admins can hide content, manage roles, or (operationally) disable/delete accounts in Supabase. This is a gap to plan before a large public launch.
- Moderators can `hide`/`restore`/`remove` posts and `hide` reported comments, with `removed` content no longer appearing publicly. "Remove" is a moderation state, not hard deletion; data is retained for audit/appeals.

## LGPD / privacy

The product is operated from Brazil and targets Brazilian residents; the privacy policy is written with LGPD principles (purpose limitation, transparency, data subject rights, security, retention). It is not a substitute for legal review before public launch.

Data categories:

- **Account data:** email, auth identifiers, password hash (handled by Supabase Auth), display name, username.
- **Profile data (public):** display name, username, avatar, bio, location, affiliation, research interests, optional GitHub/website/LinkedIn links.
- **Content data:** articles, experiments (including repos), comments, votes, reports, revisions/versions, moderation records, timestamps, IP/user-agent data processed by hosting/auth providers in logs.
- **Private data:** bookmarks/evaluations once Phase 2 UI is enabled; account export includes reports made by the user, votes, roles and content records. In Phase 1 bookmarks/evaluations are schema-only and not collected in the UI.
- **Third parties:** Supabase (database/auth/storage), Vercel (hosting/logs), GitHub (public metadata; optional token), email provider/SMTP (auth emails). No advertising or analytics trackers are included by default.
- **Location:** deploying Supabase to São Paulo (`sa-east-1`) and Vercel to `gru1` keeps primary data and compute in Brazil; confirm contractual/data-residency requirements with providers and add a DPA where applicable.

Data subject rights (Phase 1 implementation):

- **Access/portability:** `GET /api/account/export` returns a JSON export of account email, profile, roles, posts, articles, experiments, repositories, comments, votes and reports. It authenticates the caller's cookie session and reads through the user-scoped client (RLS applies); no service role is used. The settings account page links to it.
- **Deletion:** `/configuracoes/conta` requires typing the exact username and confirming; the action guards the last admin, removes avatar files, deletes the auth user, signs out, and redirects to the login page. A database trigger anonymizes the profile in place ("Conta removida", username `deleted_*`, personal fields cleared, `deleted_at` set) and unlinks `user_id`; authored posts/experiments remain attributable to a non-identifying profile and preserve research integrity and citations. Comments remain with the anonymized author profile.
- **Correction:** profile and content editing.
- **Withdrawal/objection:** use the contact channel in the privacy policy; account deletion is self-service.
- **Retention:** research content and moderation records are retained after account deletion for integrity, attribution and audit; auth/email records are managed by Supabase. Define a formal retention schedule (e.g. rate-limit cleanup, logs, backups) before launch.
- **Cookies:** only authentication/session cookies and the locale preference cookie; no marketing cookies. A cookie banner is not included; review whether one is required for your deployment.

Operational privacy checklist:

- Publish the privacy policy/terms/guidelines and set a working `NEXT_PUBLIC_CONTACT_EMAIL` before launch.
- Complete a DPIA/legal review, sign DPAs with Supabase/Vercel/email provider, document sub-processors and international transfers.
- Configure backups/PITR and a deletion request procedure for backups (backups expire on provider schedule).
- Do not seed demo users or fictional content in production; if a demo deployment is intentional, label it and restrict it.
- Configure custom SMTP with a dedicated sender domain; don't use the local built-in SMTP in production.

## Secrets and operational security

- `.env.local` and `.env*` are gitignored; `.env.example` and `.env.local.example` contain placeholders/local demo keys only.
- `SUPABASE_SERVICE_ROLE_KEY` is required only server-side. It is imported in `src/lib/supabase/admin.ts` (server-only) and the seed/test scripts. Never reference it from client components or `NEXT_PUBLIC_*`.
- `GITHUB_TOKEN` is server-only and should be a fine-grained public read token. Token/auth metadata calls are made server-side only.
- GitHub OAuth client secret and SMTP credentials live in Supabase project settings, not in the repo.
- Rotate keys if a `.env` or service-role key is exposed; deploy with least-privilege Vercel/Supabase team access; use Vercel environment variable protection/sensitive variables where available.
- Demo password and seed identities are public by design; never reuse `DemoPass123!` for real accounts.
- Production hardening checklist (also in [deployment.md](deployment.md)): custom domain + HTTPS, `NEXT_PUBLIC_SITE_URL` canonical, Supabase site URL/redirect allow-list, SMTP + SPF/DKIM/DMARC, RLS tests against a staging project, backups/PITR, log retention, dependency monitoring, branch protection, least-privilege org roles, admin MFA/SSO if available.

## Residual risks and hardening backlog

| Risk | Current mitigation | Recommended follow-up |
| --- | --- | --- |
| XSS through user content | React escaping; raw HTML disabled; Markdown plugins; no embeds | Add a strict CSP (with nonce/hash for Next scripts) and test; audit Markdown plugins/schemes; consider URL scheme allow-list |
| Session cookie readable by JS | SameSite=Lax; httpOnly not enabled by `@supabase/ssr` defaults; no raw HTML | Evaluate httpOnly cookie configuration or ensure CSP/XSS defenses; consider shorter refresh-token lifetime |
| Auth email language / cross-device links | PKCE links work same-browser; callback supports token_hash | Move to token_hash templates with localized content (documented in deployment.md); custom SMTP |
| Weak or breached passwords | Supabase Auth defaults; min length 8 in forms | Enable leaked-password protection / stronger policy in Supabase; consider MFA for staff |
| Spam/abuse at scale | Rate limits, unique constraints, reporting, moderation | CAPTCHA/Turnstile on auth/report, WAF, new-account quarantine, notifications to moderators |
| Malicious repository links/content | URL validation, commit pinning, warning, no execution | Link reputation scanning, external link interstitial, content review for sensitive repos |
| Untrusted images | Magic bytes + MIME/size + storage isolation | Image re-encoding, EXIF stripping, malware scanning, content moderation |
| No automated content classification | Human review queue | Risk triage checklist, reviewer rotation, second-review for sensitive content |
| Moderation audit not browsable | `moderation_actions` table + staff read | Admin audit UI, export, retention policy |
| No ban/suspension feature | Hide content, roles, manual Supabase account control | Account suspension workflow with audit and appeals |
| Operational dependencies | Provider auth, DB, SMTP | Status monitoring, alerting, backup restore drills, incident runbook |
| CSP and security headers | X-Content-Type-Options, X-Frame-Options, Referrer-Policy, Permissions-Policy, HSTS | Add CSP/report-only and review HSTS subdomain scope; review `Strict-Transport-Security` includeSubDomains risk |
| PII in backups/logs | Provider defaults; no analytics | Retention policy, scrub logs, DPAs, deletion in backups process |
| Account deletion vs. retention | Anonymization preserves research; no hard delete of contributions | Legal review of retention basis; user-facing explanation; appeal/erasure requests via contact |
| Open redirects | `isSafeNextPath` restricts to local paths; Supabase redirect allow-list | Keep allow-list tight; test new auth flows |
| Demos in production | Seed refuses production by default; demo mode flag off by default | Remove demo accounts before launch; restrict demo deployments |

## Security contact and responsible disclosure

For vulnerabilities in the platform itself, report privately through the contact channel configured in `NEXT_PUBLIC_CONTACT_EMAIL` rather than publishing details or exploiting them. Include affected URL, steps to reproduce, impact and any suggested remediation. The community guidelines state the same expectation. Researchers publishing dual-use AI safety work should follow the responsible-disclosure section of the guidelines and notify affected providers before publication; the platform's sensitive research queue exists to review that work before it becomes public.

## Verification

- `npm run test:rls` exercises cross-user RLS, role escalation, anonymous writes, sensitive gating, commit requirements, versioning, vote/comment integrity and account deletion against real local Supabase with JWT sessions.
- `npm run test:e2e` covers visitor access, authentication, editing, moderation, voting/commenting and LGPD deletion in a browser.
- A basic GitHub Actions workflow (`.github/workflows/ci.yml`) runs lint, typecheck, unit tests and a production build. RLS/E2E tests are not part of that default workflow; run them against an ephemeral/staging Supabase project in a protected job or before deploys (see [testing.md](testing.md)).
- Before a public launch, commission an independent review/penetration test, especially of Supabase RLS policies and auth flows.
