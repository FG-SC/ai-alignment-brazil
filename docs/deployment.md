# Deployment guide (production)

This guide targets the recommended managed deployment. For a container-first/self-hosted setup, see [self-hosting.md](self-hosting.md); the app image and `compose.yaml` are the same in both paths.

> **Current live deployment:** <https://ai-alignment-brazil.vercel.app> (Vercel team FG, functions in `gru1`) currently uses a Supabase project created in **`us-east-1`**, with GitHub OAuth enabled, GitHub ↔ Vercel auto-deploy connected, email confirmation enabled through a Gmail SMTP relay and localized token-hash templates, and no demo seed. See ["Current public deployment"](../README.md#current-public-deployment) for caveats and follow-ups. For a new production deployment, prefer `sa-east-1` and a domain-verified SMTP provider, as described below.

The managed setup uses:

- **Supabase** project in **South America (São Paulo), `sa-east-1`** — [Supabase regions](https://supabase.com/docs/guides/platform/regions).
- **Vercel** deployment with functions in **`gru1` (São Paulo)** — [Vercel regions](https://vercel.com/docs/regions), [configuring function regions](https://vercel.com/docs/functions/configuring-functions/region). `vercel.json` in this repo already sets `"regions": ["gru1"]`.
- A custom domain over HTTPS, a custom SMTP provider, and optional GitHub OAuth.

The app also works in other regions, but compute and data should be co-located with your main audience for latency and data-residency reasons. All commands below are run from the repository root unless stated otherwise.

> This guide assumes a fresh production project. Never run `npm run db:seed` or `db:reset` against production. The demo seed is for local/demo deployments and refuses production unless explicitly forced.

## 0. Before you start

- [ ] Review `messages/legal/pt-BR.json` and `messages/legal/en.json` with legal counsel and customize entity details, retention periods, contact channels and any jurisdiction-specific language. Set a real `NEXT_PUBLIC_CONTACT_EMAIL`; the legal pages replace `CONTACT_EMAIL_PLACEHOLDER` with it.
- [ ] Choose a production domain (e.g. `alinhamentobrasil.org`) and set `NEXT_PUBLIC_SITE_NAME`.
- [ ] Decide whether GitHub OAuth and demo mode are needed. Both default to **off**.
- [ ] Create accounts/orgs with least privilege for Supabase and Vercel.
- [ ] Do not commit `.env*`; only `.env.example`/`.env.local.example` belong in git.

## 1. Supabase project

1. Create a project in the Supabase dashboard, choosing **South America (São Paulo), `sa-east-1`**. Record the project ref, database password, project URL and API keys.
2. Use the **publishable/anon key** as `NEXT_PUBLIC_SUPABASE_ANON_KEY` and the **secret/service-role key** as `SUPABASE_SERVICE_ROLE_KEY`. Keep the service key server-only.
3. Link and push migrations from a trusted machine:

   ```bash
   npx supabase login
   npx supabase link --project-ref <your-project-ref>
   npx supabase db push
   ```

   This applies the four migrations in `supabase/migrations/`, including tables, triggers, RLS policies, RPCs, storage buckets (`avatars`, `content`) and storage policies. See [Supabase CLI](https://supabase.com/docs/guides/cli) for details. Do **not** use `supabase db reset --linked` on a database with real data; it destroys data. For future schema changes, add new migration files (`npx supabase migration new <name>`) and `db push`; never edit migrations that have already been applied in production.
4. Verify in SQL/Studio:
   - `select tablename, rowsecurity from pg_tables where schemaname = 'public' and tablename in ('posts','profiles','user_roles','votes','comments','reports','bookmarks','experiment_evaluations','experiment_relationships');` — RLS must be enabled.
   - `select id, name, public from storage.buckets where id in ('avatars','content');` — both buckets exist.
   - The `app_private` schema and helper functions exist.
5. Optional but recommended: run the RLS suite against a **staging** project. Copy the staging URL/keys into a temporary `.env.local`, run `npm run test:rls`, then restore local values. Never point the destructive test suite at production. (The tests create ephemeral users/posts and clean them up, but they are development tooling.)
6. Enable **backups/PITR** on your plan and check the retention window — [Supabase backups](https://supabase.com/docs/guides/platform/backups).
7. Keep database migrations and dashboard changes intentional; Supabase Studio edits bypass code review.

### 1.1 First administrator bootstrap

There is no hardcoded admin in production and no seed. After deploying (or using a local staging environment), create your first real account through the app, confirm the email, then promote it in the Supabase SQL editor:

```sql
insert into public.user_roles (profile_id, role)
select p.id, 'admin'::public.app_role
from public.profiles p
where p.username = 'your_username'
on conflict (profile_id) do update set role = excluded.role;
```

Have at least two trusted admins before launch so the last-admin guard does not lock you out. Additional roles can then be managed in `/admin/pessoas`; moderators can be assigned there too. Do not create real accounts by running the demo seed.

### 1.2 Authentication configuration

In Authentication → URL Configuration:

- **Site URL:** `https://your-domain` (no trailing slash).
- **Redirect URLs:** at minimum `https://your-domain/auth/callback**` (the app appends `?next=...` to `/auth/callback`). The callback validates `next` to local paths only. If you prefer an exact allow-list, include the exact callback path variant your deployment generates; the wildcard on the callback path is practical and still narrow. See [Redirect URLs](https://supabase.com/docs/guides/auth/redirect-urls).
- Add preview deployment origins only if you use previews, and point previews at a separate staging Supabase project. Do **not** allow arbitrary origins to your production project.

In Authentication → Providers / Settings:

- Email provider enabled; **Confirm email** enabled.
- Set a minimum password length (8+; align with the app's form validation) and, if your plan supports it, enable leaked-password protection and refresh-token rotation. See [Password security](https://supabase.com/docs/guides/auth/password-security) and [Auth rate limits](https://supabase.com/docs/guides/auth/rate-limits).
- Set JWT expiry/refresh token settings appropriate to your risk model; consider MFA for staff accounts where available (the app does not implement its own MFA UI in Phase 1).
- Review email rate limits so a launch spike or abuse attempt does not exhaust auth emails.

### 1.3 Custom SMTP (required for production)

The built-in Supabase SMTP is intended for local development and is not adequate for production deliverability. Configure a custom SMTP provider (Postmark, Resend, SES, Mailgun, SendGrid, etc.) in Authentication → SMTP Settings: host, port, username, password, sender email, sender name. Follow [Send emails with custom SMTP](https://supabase.com/docs/guides/auth/auth-smtp).

- Use a dedicated subdomain/sender (e.g. `no-reply@mail.your-domain`) and configure **SPF, DKIM and DMARC** with your DNS provider.
- Verify sending limits and bounce/complaint handling with your provider.
- Test sign-up confirmation, resend confirmation, password recovery, and (if enabled) email change with real inboxes, including Gmail/Outlook spam placement.
- Do not use the demo/local Mailpit in production; Mailpit is only for local E2E.
- **Current live deployment:** for expediency without a branded domain, it relays through Gmail SMTP (`smtp.gmail.com:465`) using a Google app password, with `smtp_admin_email` set to the maintainer's Gmail address and an email rate limit of 30/hour. That is suitable for an MVP but not for high volume or a mature brand — migrate to a dedicated provider and verified domain. The app password lives only in Supabase Auth settings; revoke it in Google Account → Security → App passwords when rotating.

### 1.4 Localized, cross-device email templates (recommended)

Local Supabase's default templates are English and link through `{{ .ConfirmationURL }}`, which uses PKCE in this app and therefore requires the same browser that started the flow. The callback route already supports `token_hash` + `type` verification, so production should switch to token-hash templates. This also enables localized bodies via user metadata.

The current deployment's full, versioned templates (with inline styling and pt-BR/English branches) live in [`docs/email-templates/`](email-templates/README.md); apply those to Supabase Auth rather than copying the minimal snippets below. Supabase caches compiled templates for roughly ten minutes, so allow time after changing them and check Auth Logs for template parse errors (GoTrue silently falls back to its built-in template on parse errors).

The app sets `language` (`pt-BR` or `en`) in `user_metadata` on sign-up and always sets `emailRedirectTo` to the app's `/auth/callback?next=...` URL. Therefore, in the confirmation template, link to `.RedirectTo` and append `token_hash` + `type`:

```html
{{ if eq .Data.language "en" }}
  <p>Confirm your email address to finish signing up.</p>
  <p><a href="{{ .RedirectTo }}&token_hash={{ .TokenHash }}&type=email">Confirm email</a></p>
{{ else }}
  <p>Confirme seu e-mail para concluir o cadastro.</p>
  <p><a href="{{ .RedirectTo }}&token_hash={{ .TokenHash }}&type=email">Confirmar e-mail</a></p>
{{ end }}
```

For the recovery template, use `type=recovery` instead:

```html
{{ if eq .Data.language "en" }}
  <p>A password reset was requested for your account.</p>
  <p><a href="{{ .RedirectTo }}&token_hash={{ .TokenHash }}&type=recovery">Reset password</a></p>
{{ else }}
  <p>Foi solicitada a redefinição de senha da sua conta.</p>
  <p><a href="{{ .RedirectTo }}&token_hash={{ .TokenHash }}&type=recovery">Redefinir senha</a></p>
{{ end }}
```

Notes:

- The template link relies on `.RedirectTo` containing the app callback URL, which our server actions always supply (`emailRedirectTo`). Do not change the app to omit `emailRedirectTo` without updating these templates.
- `type=email` is the sign-up confirmation type used by GoTrue; `type=recovery` is for password reset. Our `/auth/callback` passes the type directly to `verifyOtp` and redirects to a validated `next` path.
- Use a bilingual subject such as `Confirme seu e-mail / Confirm your email` (or localize subjects if your project version supports it), and style the full HTML with inline CSS as required by your SMTP provider.
- Users created via GitHub OAuth do not go through these templates; they have no `language` metadata, so the Portuguese branch is the default.
- Test both locales on staging and verify a link opened on a different browser/device. See [Email templates](https://supabase.com/docs/guides/auth/auth-email-templates) and [Customizing emails by language](https://supabase.com/docs/guides/troubleshooting/customizing-emails-by-language-KZ_38Q).
- Keep extra copies of templates in your ops repository/notes; Supabase Dashboard is the source of truth for production templates. If you want local parity, add `content_path` entries to `supabase/config.jsonc` and the template files under `supabase/templates/`, then restart the local stack and re-run the E2E/auth tests.

### 1.5 Storage

- The migrations create `avatars` and `content` with public read and owner-folder write policies. Verify both buckets exist and are readable after upload.
- Review bucket size/MIME limits in Storage settings; the app enforces 2 MB and JPEG/PNG/WebP magic bytes for avatars. Do not enable SVG uploads.
- Uploaded avatars are public URLs; treat them as public profile data.
- Configure a CDN/caching policy if needed. Storage access is not used for private files in Phase 1.

### 1.6 Optional GitHub OAuth

Only needed if you want "Continuar com GitHub":

1. Create a GitHub OAuth App (Settings → Developer settings → OAuth Apps).
   - Homepage URL: `https://your-domain`
   - Authorization callback URL: `https://<project-ref>.supabase.co/auth/v1/callback`
2. In Supabase → Authentication → Providers → GitHub, enable it and paste the client ID/secret.
3. Ensure `https://your-domain/auth/callback**` is in the redirect allow-list.
4. Set `NEXT_PUBLIC_GITHUB_OAUTH_ENABLED=true` in Vercel and redeploy. The button/route stay hidden otherwise.
5. Test login, new-account profile creation, and that the GitHub username/display name fallbacks are acceptable. See [Login with GitHub](https://supabase.com/docs/guides/auth/social-login/auth-github).

The app's GitHub OAuth start route (`/auth/oauth`) is server-side and builds the PKCE callback URL; it does not expose provider secrets.

### 1.7 Optional GitHub metadata token

Set `GITHUB_TOKEN` server-side to a fine-grained token with public read access if you expect more than 60 repository metadata requests/hour. This token is used only when saving/seeding experiments with repositories; no repository code is fetched. Without a token, GitHub's unauthenticated rate limit applies.

## 2. Vercel deployment

1. Push the repository to GitHub/GitLab/Bitbucket (initialise git if needed).
2. In Vercel, **Add New → Project**, import the repo. Framework preset: Next.js. Build command: `npm run build`; install command: `npm install`; output handled by Next.js. Use Node.js 22+ (Node 24 was used during development). Git-triggered deployments require a GitHub Login Connection on the Vercel account; if you deploy via CLI first, connect GitHub in Vercel's account settings and run `npx vercel git connect` (the CLI will report the missing login connection otherwise). Manual CLI deploys work without it: `npx vercel deploy --prod --yes`.
3. Set environment variables for Production (and Preview/Development as appropriate) before the first build:
   - `NEXT_PUBLIC_SUPABASE_URL` = `https://<project-ref>.supabase.co`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY` = publishable/anon key
   - `SUPABASE_SERVICE_ROLE_KEY` = secret/service-role key (**sensitive**, server-only)
   - `NEXT_PUBLIC_SITE_URL` = `https://your-domain`
   - `NEXT_PUBLIC_SITE_NAME` = your chosen name
   - `NEXT_PUBLIC_CONTACT_EMAIL` = monitored contact address
   - `NEXT_PUBLIC_DEMO_MODE` = `false`
   - `NEXT_PUBLIC_GITHUB_OAUTH_ENABLED` = `true` only if configured
   - `GITHUB_TOKEN` = optional server-side token
   - Do not set `ALLOW_DEMO_SEED`.
   `NEXT_PUBLIC_*` values are inlined at build time; changing them requires a redeploy. Mark secrets as sensitive/protected in Vercel per your plan — see [Environment variables](https://vercel.com/docs/projects/environment-variables).
4. The repo's `vercel.json` sets function region **`gru1`** (São Paulo). Confirm in Project Settings → Functions/Regions that the production region is São Paulo; plan limits apply (Hobby supports a single region) — see [Vercel regions](https://vercel.com/docs/regions). Keeping functions in São Paulo reduces round trips to Supabase `sa-east-1`.
5. Deploy. Add your custom domain (Project → Domains) and configure DNS; enforce HTTPS. Update `NEXT_PUBLIC_SITE_URL` to the final canonical origin, redeploy, and update Supabase Site URL/Redirect URLs to the same domain — see [Vercel domains](https://vercel.com/docs/domains).
6. If you use Preview deployments, give them their own Supabase staging project and env vars. Do not point preview URLs at production auth redirects/data; set `NEXT_PUBLIC_SITE_URL` appropriately per environment.

### Build notes

- The sitemap is generated on demand at request time and queries the public read RPC; its content query is wrapped in try/catch, so a transient database failure degrades to static-route entries rather than a 500. The site needs correct env vars at runtime.
- Next.js functions are dynamic (cookies/session); no special cache configuration is required.
- Security headers (including HSTS) are set in `next.config.ts`; verify them after deployment with `curl -I`. HSTS includes subdomains; make sure all subdomains of your domain are HTTPS before launch (or adjust the header).
- The `experimental.serverActions.bodySizeLimit` is 10 MB; avatar validation enforces 2 MB at the action level. Review if you add uploads.

## 3. Post-deploy verification

- [ ] `https://your-domain` loads; `/en` loads; language switch and localized URLs work.
- [ ] `/sitemap.xml` and `/robots.txt` load and do not include drafts/sensitive items/admin routes.
- [ ] Security headers present on HTML responses (nosniff, X-Frame-Options, Referrer-Policy, Permissions-Policy, HSTS).
- [ ] Sign up with a real inbox; confirmation email arrives (sender/domain correct), link works on desktop and mobile/other browser (token-hash templates), profile created, email verified.
- [ ] Password recovery works end-to-end.
- [ ] GitHub OAuth works if enabled, or button/route is hidden/disabled when flag is false.
- [ ] Admin bootstrap completed; `/admin` loads; staff vs admin controls are correct; `/admin/people` is admin-only; members get 404 on `/admin`.
- [ ] Publish a test article and experiment (with repository and pinned commit); verify detail page, citation, version badge, immediate sitemap presence, and search.
- [ ] Vote, comment, report; admin resolves/hides; sensitive experiment can be marked pending and approved; verify public visibility changes.
- [ ] Upload an avatar and an invalid/non-image file; verify magic-byte and size rejection.
- [ ] Export account data JSON; delete a throwaway account with username confirmation; verify login fails and profile shows "Conta removida"/research remains; then remove test rows if desired.
- [ ] Check Supabase Auth logs, Postgres logs and Vercel function logs for errors; confirm rate limits and RLS test results on staging.
- [ ] Run a lightweight accessibility audit and test on mobile widths; verify keyboard navigation in menus/dialogs.
- [ ] Update the privacy policy/terms/guidelines and contact email before inviting users; announce security/community reporting channels.

## 4. Operations

- **Backups/recovery:** enable daily backups/PITR; document restore procedure and test in a staging project. Backups include auth and content data; align retention with your privacy policy. See [Supabase backups](https://supabase.com/docs/guides/platform/backups).
- **Monitoring:** Supabase logs (API, Postgres, Auth, Storage), Vercel logs/analytics, uptime checks, and SMTP provider bounce/complaint dashboards. The app does not bundle Sentry or analytics; add a privacy-respecting error tracker if desired and update the privacy policy.
- **Alerts:** monitor 5xx rates, auth error spikes, DB connection limits, storage growth, rate-limit rejections and open reports/pending sensitive reviews. The admin overview shows open report and pending-sensitive counts for staff.
- **Deploy rollback:** Vercel supports instant rollback to a previous deployment. Database migrations are forward-only; use expand/contract patterns for breaking schema changes and keep old functions compatible during rollout. Back up before risky migrations.
- **Dependency updates:** run `npm audit` (currently zero known advisories) and update regularly; review Supabase CLI/major Next.js upgrade notes. Next.js writes upgrade reminders in `AGENTS.md`; follow them as appropriate.
- **Abuse response:** monitor reports; keep an eye on auth email abuse and rate limits. Add CAPTCHA/Turnstile/WAF if abuse appears. See [security.md](security.md) and [moderation.md](moderation.md).
- **Access management:** least-privilege roles in Supabase/Vercel; rotate service keys if leaked; require MFA for provider accounts; separate staging/production.
- **Data requests:** monitor the contact inbox; use Studio/service-role SQL only when necessary and log actions. The self-service export/deletion paths are the primary route.
- **Demo deployments:** if you deliberately run a public demo, set `NEXT_PUBLIC_DEMO_MODE=true`, seed only with `ALLOW_DEMO_SEED=true` on a dedicated demo project, label fictional content clearly, and do not mix real user data. Demo accounts have a public password.

## 5. Launch checklist (condensed)

- [ ] Legal docs customized and reviewed; contact email monitored; privacy/terms/guidelines published.
- [ ] Supabase in `sa-east-1`; migrations pushed; buckets/RLS verified; backups/PITR; auth URL allow-list.
- [ ] Custom SMTP + SPF/DKIM/DMARC; localized token-hash templates tested across devices.
- [ ] Vercel in `gru1`; production env vars; demo mode off; domain/HTTPS; HSTS reviewed.
- [ ] First admins created; at least two admins; staff roles assigned.
- [ ] Staging RLS tests and production smoke tests passed.
- [ ] Monitoring/alerts and incident contacts defined.
- [ ] Demo content not present in production; no `ALLOW_DEMO_SEED`.
- [ ] Security review / penetration test scheduled before high-profile launch.

## External references

- [Supabase regions](https://supabase.com/docs/guides/platform/regions) · [Vercel regions](https://vercel.com/docs/regions) · [Vercel function regions](https://vercel.com/docs/functions/configuring-functions/region)
- [Supabase CLI](https://supabase.com/docs/guides/cli) · [Redirect URLs](https://supabase.com/docs/guides/auth/redirect-urls) · [Auth rate limits](https://supabase.com/docs/guides/auth/rate-limits)
- [Send emails with custom SMTP](https://supabase.com/docs/guides/auth/auth-smtp) · [Email templates](https://supabase.com/docs/guides/auth/auth-email-templates) · [Customizing emails by language](https://supabase.com/docs/guides/troubleshooting/customizing-emails-by-language-KZ_38Q)
- [Login with GitHub](https://supabase.com/docs/guides/auth/social-login/auth-github) · [Password security](https://supabase.com/docs/guides/auth/password-security) · [Storage access control](https://supabase.com/docs/guides/storage/security/access-control)
- [Supabase backups](https://supabase.com/docs/guides/platform/backups) · [Going into production](https://supabase.com/docs/guides/deployment/going-into-prod) · [Vercel environment variables](https://vercel.com/docs/projects/environment-variables)
