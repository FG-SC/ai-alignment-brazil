# Self-hosting with Docker

This guide describes running Alinhamento Brasil entirely on infrastructure you control. It complements [deployment.md](deployment.md), which covers the recommended managed setup (Vercel + hosted Supabase).

## What runs where

```text
                         HTTPS (reverse proxy / TLS)
                                   │
                     ┌─────────────┴──────────────┐
                     ▼                            ▼
          ┌─────────────────────┐      ┌──────────────────────────┐
          │  App container      │─────▶│  Supabase self-hosted    │
          │  compose.yaml (web) │ API  │  Postgres, Auth, REST,   │
          │  Next.js standalone │      │  Storage, gateway, Studio│
          └─────────────────────┘      └──────────────────────────┘
                     │                            │
                     └──────────────┬─────────────┘
                                    ▼
                         SMTP provider (auth emails)
```

- **App:** this repository's `Dockerfile` + `compose.yaml`. Locally it works against the Supabase CLI stack; in production it runs against hosted or self-hosted Supabase.
- **Backend:** Supabase is a multi-service stack (Postgres, GoTrue/Auth, PostgREST, Storage, gateway, Studio, …). The maintained, versioned distribution is Supabase's official Docker Compose; we deliberately do not vendor a copy here so upgrades and security fixes follow Supabase's releases. See [Self-Hosting with Docker](https://supabase.com/docs/guides/self-hosting/docker).
- **Local development:** `npm run db:setup` already starts the complete backend as containers through the Supabase CLI (Postgres, Auth, PostgREST, Storage, Studio, Mailpit), and `npm run docker:up` adds the app container. This is the fastest "everything in containers" loop for contributors.

For a local container-only stack you need only three commands (the app joins the Supabase CLI Docker network through `compose.local.yaml`):

```powershell
npm run db:setup
Copy-Item .env.docker.example .env.docker
npm run docker:local:up
```

The rest of this document is for internet-facing self-hosting. For a hosted Supabase backend (managed), use the base `compose.yaml` via `npm run docker:up` with `.env.docker` pointing at the hosted project.

## 1. Host and DNS

- Use a Linux host (Docker Engine + Compose plugin) or a container platform. Size for Supabase's official requirements plus the app; budget at least 2–4 vCPU and 8 GB RAM for a small community deployment, and more if you enable Studio/analytics/realtime features.
- Point two DNS names at the host: e.g. `your-domain` (app) and `supabase.your-domain` (API gateway). Put a TLS-terminating reverse proxy (Caddy, Traefik, nginx) in front of ports `3000` (app) and the Supabase gateway port (`8000` by default).
- Expose only `80/443` publicly. Do **not** expose Postgres (`5432`/`54322`), Studio, or internal Supabase services directly to the internet.

## 2. Prepare Supabase (self-hosted)

Follow the official guide: <https://supabase.com/docs/guides/self-hosting/docker>. Summary:

1. Fetch the official Supabase `docker/` directory and pin the release/version you are deploying. Run the provided `docker compose` stack per the guide.
2. Create/edit `.env` with strong, unique values:
   - `JWT_SECRET` (generate with `openssl rand -base64 32`), `ANON_KEY` and `SERVICE_ROLE_KEY` derived from that secret, `POSTGRES_PASSWORD`, `DASHBOARD_PASSWORD`, `SECRET_KEY_BASE`, `VAULT_ENC_KEY`, `PG_META_CRYPTO_KEY`, etc. Follow the guide's key-generation commands.
   - `API_EXTERNAL_URL=https://supabase.your-domain`
   - `SITE_URL=https://your-domain`
   - `ADDITIONAL_REDIRECT_URLS=https://your-domain/auth/callback**,http://localhost:3000/auth/callback**` (keep localhost only for staging/dev)
   - SMTP settings (`SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_SENDER_NAME`, `SMTP_ADMIN_EMAIL`). See [custom SMTP](https://supabase.com/docs/guides/auth/auth-smtp). For a smoke test you can use Mailpit locally, but do not run production auth email through an unauthenticated local inbox.
   - GitHub OAuth only if needed (set `GITHUB_ENABLED`, client ID/secret, redirect URI `https://supabase.your-domain/auth/v1/callback`).
3. Start the stack and verify at least the gateway, Auth, REST and Storage are healthy (`docker compose ps`). On first boot Postgres initializes the `auth` and `storage` schemas via the auth/storage services.
4. Apply this project's migrations **after** the stack is healthy. Either use the Supabase CLI or `psql`:

   ```bash
   # Option A: Supabase CLI with a direct database URL (no project link needed)
   npx supabase db push --db-url "postgresql://postgres:<POSTGRES_PASSWORD>@<host>:5432/postgres"

   # Option B: apply the SQL files in order with psql
   for f in supabase/migrations/*.sql; do
     psql "postgresql://postgres:<POSTGRES_PASSWORD>@<host>:5432/postgres" \
       -v ON_ERROR_STOP=1 -f "$f"
   done
   ```

   Run migrations in filename order. The migrations create the `app_private` schema, tables, grants, RLS policies, triggers, RPCs and the `avatars`/`content` storage buckets. If a migration fails because `auth` or `storage` schemas do not exist yet, wait for those services to finish initializing and re-run. Always back up before applying migrations.

   > **Storage schema note:** our migrations insert rows/policies into `storage.buckets` and `storage.objects`; ensure the self-hosted Storage service has run its own migrations first. If your self-hosted version uses a different storage schema, adapt the storage section of `20261214000100_security_and_automation.sql` accordingly.

5. Verify RLS from a trusted connection:

   ```sql
   select tablename, rowsecurity from pg_tables
   where schemaname = 'public'
     and tablename in ('posts','profiles','user_roles','votes','comments','reports');
   ```

   All should be `true`. Also confirm the `avatars` and `content` buckets exist and that `app_private` helper functions are present.
6. Do **not** run the demo seed on a real production database unless you intentionally want the fictional demo dataset. To create the first admin, register a real account through the app, then promote it (SQL editor/psql):

   ```sql
   insert into public.user_roles (profile_id, role)
   select p.id, 'admin'::public.app_role
   from public.profiles p
   where p.username = 'your_username'
   on conflict (profile_id) do update set role = excluded.role;
   ```

   In a fully self-hosted install, you can seed a demo/staging database with `npm run db:seed` pointed at the self-hosted API (set `.env.local` to its URL/keys and set `ALLOW_DEMO_SEED=true` deliberately). Review [security.md](security.md) first.

## 3. Configure and run the app container

Create `.env.docker` on the app host with the self-hosted values:

```dotenv
NEXT_PUBLIC_SUPABASE_URL=https://supabase.your-domain
NEXT_PUBLIC_SUPABASE_ANON_KEY=<ANON_KEY from Supabase .env>
SUPABASE_SERVICE_ROLE_KEY=<SERVICE_ROLE_KEY from Supabase .env>
NEXT_PUBLIC_SITE_URL=https://your-domain
NEXT_PUBLIC_SITE_NAME=Alinhamento Brasil
NEXT_PUBLIC_CONTACT_EMAIL=contato@your-domain
NEXT_PUBLIC_DEMO_MODE=false
NEXT_PUBLIC_GITHUB_OAUTH_ENABLED=false
GITHUB_TOKEN=
APP_PORT=3000
```

Then:

```bash
docker compose --env-file .env.docker up -d --build
docker compose --env-file .env.docker ps
curl -fsS http://127.0.0.1:3000/api/health
```

Notes:

- `NEXT_PUBLIC_*` variables are compiled into the image. After changing any of them, rebuild (`up -d --build` or `docker compose build`).
- `SUPABASE_SERVICE_ROLE_KEY` and `GITHUB_TOKEN` are runtime-only. Keep them in a secrets manager or a root-readable `.env.docker`; never commit them.
- The Supabase anon key is intended to be public (it is embedded in the client/build); security comes from RLS. The service-role key is not public.
- Put the app behind your TLS reverse proxy and forward `Host`/`X-Forwarded-Proto`/`X-Forwarded-Host`; our auth callback builds redirects from `NEXT_PUBLIC_SITE_URL` (preferred) or forwarded headers. Set `NEXT_PUBLIC_SITE_URL` to the exact canonical HTTPS origin used by users.
- Auth email confirmation/recovery links should use token-hash templates (cross-device) and localized templates; see [deployment.md](deployment.md#14-localized-cross-device-email-templates-recommended). Configure the templates in your self-hosted GoTrue/Supabase configuration following Supabase's self-hosting docs.
- Storage URLs returned by the app use the Supabase API URL; make sure `https://supabase.your-domain` is publicly reachable and matches `API_EXTERNAL_URL`/`SUPABASE_PUBLIC_URL` in the Supabase `.env`.

## 4. TLS and domain layout

Example with Caddy (minimal):

```caddyfile
your-domain {
  reverse_proxy 127.0.0.1:3000
}

supabase.your-domain {
  reverse_proxy 127.0.0.1:8000
}
```

- Ensure the Supabase gateway is configured with the public API URL (`API_EXTERNAL_URL`/`SUPABASE_PUBLIC_URL`) so Auth redirects, Storage public URLs and OpenAPI references use `https://supabase.your-domain`.
- Consider restricting Supabase Studio to an internal network or VPN. The official compose exposes Studio through the gateway; change the default dashboard credentials immediately.
- Do not let Postgres or internal service ports reach the public internet. Use host firewall rules and/or a private Docker network.
- If you terminate TLS at the proxy, make sure the app receives the correct `Host`/forwarded headers. The auth routes use `NEXT_PUBLIC_SITE_URL` first.

## 5. Operations checklist

- [ ] Strong, unique Supabase secrets; dashboard password rotated; no defaults; secrets not in git.
- [ ] TLS on both app and Supabase API; HSTS; only 80/443 public.
- [ ] SMTP configured with SPF/DKIM/DMARC; auth emails tested (confirm, reset, resend) across browsers/devices.
- [ ] `NEXT_PUBLIC_DEMO_MODE=false`; no demo admin accounts with public passwords.
- [ ] Migrations applied and verified; RLS suite run against a staging copy.
- [ ] First real admin created; at least two admins; backups and restore tested.
- [ ] Container image rebuilt and redeployed on application changes; Supabase images pinned and updated deliberately.
- [ ] Backups: Postgres volume + storage volume + Supabase `.env`; schedule `pg_dump` and off-site copies. Test restore.
- [ ] Monitoring: container health (`/api/health`), reverse proxy logs, Supabase logs, SMTP deliverability, disk space (storage volume), backup status.
- [ ] Upgrades: follow Supabase self-hosting release notes; back up before upgrading; keep the official compose version pinned. Our app container expects the current schema from `supabase/migrations` — apply new migrations before deploying app changes that need them.
- [ ] Limit access to Studio and the host; use SSH keys, firewall, fail2ban/WAF as appropriate.
- [ ] Legal/privacy: update the privacy policy for your hosting provider/data location; execute DPAs where needed; document retention/backup deletion.

## 6. Trade-offs vs managed hosting

Self-hosting gives control over data residency and cost, but you own uptime, security patching of many services (Postgres, GoTrue, PostgREST, Storage, gateway, Studio), backups, SMTP deliverability, monitoring and incident response. For a small community team, hosted Supabase (São Paulo) + Vercel (`gru1`) is usually lower-risk and faster to operate; use the managed guide in [deployment.md](deployment.md). The app is the same container/image in both cases.

## Scope note

The local Docker path (app container + Supabase CLI backend containers) is exercised by this repository's tests. The internet-facing self-hosted Supabase setup above follows Supabase's official Docker distribution; it is not vendored in this repo and should be validated in a staging environment before launch. If you want a single maintained Compose file with the backend included, pin and adapt Supabase's official release under your infrastructure repository and wire the app container to its gateway as shown above.
