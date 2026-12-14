# Contributing to Alinhamento Brasil

Obrigado pelo interesse! / Thank you for your interest. Alinhamento Brasil is an open research infrastructure for the Brazilian AI Alignment & AI Safety community. We welcome contributions in Portuguese or English: bug fixes, design and accessibility improvements, documentation, tests, moderation tooling, and carefully reviewed features from the [roadmap](docs/roadmap.md).

Please read the [community guidelines](docs/moderation.md) and the `diretrizes` page (pt-BR `/diretrizes`; English `/en/guidelines`) before participating. Be respectful, assume good faith, protect people's data and do not publish operational harmful content outside the sensitive-review process.

## Ways to help

- Report bugs and usability issues with clear reproduction steps.
- Improve Portuguese/English copy and accessibility.
- Review RLS policies, triggers and tests (security-sensitive areas).
- Build Phase 1.5/2 items from [docs/roadmap.md](docs/roadmap.md): moderation console, notifications, replication/evaluation UI, guidelines CMS, CI/E2E infrastructure.
- Improve deployment/self-hosting documentation and test it on your infrastructure.
- Triage community reports if you are invited as a moderator.

For security vulnerabilities, **do not open a public issue**; follow [SECURITY.md](SECURITY.md). For sensitive AI safety research, follow the responsible-disclosure process in the community guidelines.

## Development setup

Prerequisites: Node.js 22+ (24 recommended), npm, Docker Desktop or Docker Engine with Compose, and a Supabase CLI (already a devDependency).

```bash
git clone https://github.com/FG-SC/ai-alignment-brazil.git
cd ai-alignment-brazil
npm install
cp .env.local.example .env.local      # PowerShell: Copy-Item .env.local.example .env.local
npm run db:setup                      # start local Supabase containers, migrate, seed demo data
npm run dev
```

Open http://localhost:3000. Demo accounts and local services are listed in [README.md](README.md). Before opening a PR, run the checks below. First-time Playwright users must run `npx playwright install chromium`.

### Container workflow

```bash
npm run db:setup
cp .env.docker.example .env.docker
npm run docker:local:up        # build + start app container at localhost:3000 on the Supabase Docker network
npm run docker:local:logs
npm run docker:local:down
```

The app container and compose files are documented in the README; full self-hosting is covered in [docs/self-hosting.md](docs/self-hosting.md). Never commit `.env*` files or secrets.

## Checks required before a PR

```bash
npm run lint
npm run typecheck
npm test                 # hermetic unit tests
npm run build            # production build
# With local Supabase running:
npm run test:rls         # RLS, triggers and authorization tests
npm run db:reset && npm run db:seed
npm run test:e2e         # Playwright acceptance flows (fresh seed required)
```

- Unit tests must remain hermetic (no network/database).
- RLS tests create and clean up isolated users/content; see [docs/testing.md](docs/testing.md).
- E2E tests assume a freshly seeded database because they approve the seeded pending sensitive experiment and resolve seeded reports. They also register and delete a throwaway account.
- If you change the schema, add a new migration file under `supabase/migrations/`, run `npm run db:reset`, `npm run db:seed`, and update `docs/architecture.md`/`docs/security.md` as needed. Never edit a migration that has already been applied in production.
- If you change user-facing text, update both `messages/pt-BR.json` and `messages/en.json` (and legal fragments when relevant). Message keys must not contain dots. Run `npm test` to catch parity drift.
- If you change `NEXT_PUBLIC_*` variables, update `.env.example`, `.env.docker.example`, README and Docker docs; remember they are build-time values.
- If you change auth redirects, cookies or callbacks, verify both local and container flows (the E2E registration test covers email confirmation; OAuth requires provider credentials).

## Architecture and code conventions

Read [AGENTS.md](AGENTS.md), [docs/architecture.md](docs/architecture.md) and [docs/security.md](docs/security.md) before touching database security, auth, storage, moderation or versioning.

- **Database is the authority.** Server Actions improve UX, but RLS, column grants, constraints, triggers and vetted RPCs enforce authorization. Do not move checks out of SQL, and never use `SUPABASE_SERVICE_ROLE_KEY` on normal user paths.
- **Separate public visibility from read access.** Public feeds/search/sitemap must use `public_post_cards`/`search_posts`/`post_is_public` predicates so drafts and pending sensitive research cannot leak, even for staff. Admin pages use staff RLS for review.
- **Roles stay in `user_roles`.** Privileged operations go through `security definer` RPCs with role checks and audit rows.
- **Append-only history.** Don't mutate article revisions or experiment versions; new features should reference versions.
- **Markdown safety.** Raw HTML stays disabled; never enable `rehype-raw` on user content. Validate URL schemes, uploads and file magic bytes.
- **Forms.** Use `useServerActionForm` where fields must survive validation/database errors. Keep server actions returning `ActionState`.
- **i18n.** Use localized pathnames and navigation helpers; both locales are first-class, with pt-BR as the default.
- **Accessibility and mobile.** Preserve labels, focus states, keyboard behavior and the 390px no-overflow expectation; include screenshots in PRs for visual changes.
- **Docs.** Update README, docs and screenshots when behavior or setup changes. Keep `README.md` accurate for new contributors.

## Pull requests

1. Open an issue for significant behavior/scope changes, especially database, auth, moderation, data lifecycle or new dependencies.
2. Use a focused branch (e.g. `feat/replication-ui`, `fix/report-queue`) and small, reviewable commits. Conventional commit prefixes are welcome but not required.
3. Describe what changed, why, how you tested it, screenshots for UI changes, and any migrations/security implications.
4. Make sure CI and the required checks pass. Never include secrets, `.env*`, access tokens or personal data in commits, screenshots or test fixtures.
5. Do not force-push shared branches or merge your own security-sensitive PR without review.

Maintainers should review database/security changes with extra care: migrations, grants, RLS policies, `security definer` functions, auth redirects, uploads, account export/deletion and rate limiting. When in doubt, add a test and document the residual risk.

## Adding dependencies

Prefer existing dependencies and platform capabilities. For a new dependency, explain what it replaces, check its license and maintenance status, run `npm audit`, and make sure it is not needed only for a one-off script. Avoid client-side secret exposure and unnecessary client JavaScript.

## Data, privacy and content

- Use fictional data in tests and demos; do not commit real personal data, production dumps or customer content.
- Demo content is fictional. Real research content must respect licenses, privacy, consent and responsible-disclosure expectations.
- Account deletion anonymizes profiles and retains authored research; don't add hard-delete cascades or change retention/LGPD flows without a product/legal decision and updated tests/docs.
- Security and privacy reporting: [SECURITY.md](SECURITY.md).

## Licensing

The source code is released under the [MIT License](LICENSE). By contributing, you agree that your contributions are provided under the same MIT License and that you have the right to submit them. Seeded/demo content is fictional and individual articles/experiments declare their own content licenses; third-party repositories and metadata remain their owners' property. No contributor license agreement is required for ordinary contributions.

## Questions

Open a GitHub issue for general questions, or use the contact channel configured for the deployed site. For conduct concerns, contact the maintainers privately. Thank you for helping build a safer, more open AI research community in Brazil.
