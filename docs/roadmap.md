# Roadmap and scope decisions

The project was deliberately scoped so Phase 1 is a coherent, useful product rather than a thin layer over many unfinished features. The sections below record what shipped, what is intentionally deferred, and what the next phases should build.

## Phase 1 — delivered (MVP)

- Public, bilingual (pt-BR default / English under `/en`) research platform.
- Articles and structured experiments, Markdown + math + code, revisions and versions.
- GitHub repository pinning with commit enforcement and metadata.
- Votes, one-level comments, reports, profiles, search, filters, pagination.
- Auth (email/password, confirmation, recovery, optional GitHub OAuth).
- Settings: profile/avatar, JSON export, username-confirmed account deletion (LGPD).
- Moderation: report queue, hide/restore/remove posts, hide reported comments, sensitive research review/approval/revocation, feature/unfeature (admin), roles (admin), last-admin guard, audit trail.
- Legal documents in both languages and responsible-disclosure guidance.
- Local Supabase stack, demo seed, unit/RLS/E2E tests, deployment and security docs.

See the README for the full delivered-feature table and acceptance mapping.

## Phase 1.5 — launch hardening

These are operational/quality improvements that should land before or shortly after a public launch; they are intentionally not blocking the MVP:

1. **Auth email localization and cross-device confirmation** — custom SMTP, token-hash confirmation/recovery templates localized via `.Data.language` (the callback already supports token-hash). Snippets are in [deployment.md](deployment.md).
2. **Expand CI** — the basic GitHub Actions workflow already runs lint, typecheck, unit tests and build; add RLS tests and Playwright E2E on a protected job/staging with ephemeral Supabase. Documented in [testing.md](testing.md).
3. **Moderation console completeness** — comment browser/restore UI, audit-log viewer, resolution notes UI, reviewer notes/second review, author notifications on sensitive decisions and report outcomes.
4. **Account enforcement** — suspension/ban flow with audit, appeal path, and session revocation; currently only content moderation/role changes exist.
5. **Guidelines CMS or versioned legal pages** — current legal text is versioned with code; a lightweight legal-page table with admin editing and change history would reduce deploy coupling.
6. **Observability and security hardening** — error tracking, uptime/alerting, CSP (report-only then enforce), cookie policy review, MFA/SSO for staff, CAPTCHA/Turnstile on auth/report, image re-encoding/EXIF stripping, dependency and secret scanning.
7. **Backups and runbooks** — PITR verification, restore drill, incident response, retention schedule, data-request playbook.
8. **Accessibility and visual QA** — automated axe checks, keyboard/screen-reader passes, visual regression, localization copy review by native English/Portuguese editors.
9. **Admin analytics** — open reports, pending sensitive queue age, time-to-resolution, new members, content velocity (privacy-respecting aggregate counts).
10. **Content governance** — seeded demo content replaced, editorial policy for featured items, conflicts-of-interest policy, moderation roster/rotation and escalation contacts.

## Phase 2 — collaboration and replication

The schema already includes foundations (`bookmarks`, `experiment_evaluations`, `experiment_relationships`) so these features can be added without reshaping content/versioning:

- **Bookmarks/saved reading list** — already has owner-scoped RLS; add UI on cards/detail and a private saved list. Delete bookmarks on account deletion or include them in export.
- **Structured evaluations** — five criteria (methodological quality, reproducibility, clarity, originality, usefulness) + optional comment; one evaluation per member per experiment; non-author gating already in RLS; add summary distributions, display and editing, and anti-abuse rules.
- **Replication workflow** — a "Derive/replicate this experiment" flow that pre-fills a child experiment, selects the target parent version, records relation type (`replication`, `variation`, `extension`, `challenge`), outcome (`reproduced`, `partial`, `failed`, `inconclusive`), what changed and why; lineage graph on experiment pages; version comparison/diff; contributions to replication counts on home/profile; moderation rules for disputed outcomes. The `experiment_relationships` table is intentionally select-only in Phase 1; writes should go through a vetted RPC that validates parent/child authorship, target version ownership and outcome rules, and writes audit/version rows.
- **Notifications** — in-app and email digests for replies, mentions, moderation decisions, sensitive-review outcomes, replication outcomes, and followed threads; needs preferences, unsubscribe, and rate-limited outbox. Consider Supabase + Resend/Postmark and a queue.
- **Discussions** — the `posts.kind` enum already reserves `discussion`; add a discussion composer, threaded or flat comments, and moderation views. Keep research content and informal discussion epistemically distinct.
- **"Calls for collaboration"** — structured posts or experiment fields for collaborators sought, methods/benchmarks needed, timeline and contact; browse/filter; notifications; moderation.
- **Improved search** — cross-language synonyms, stemming/weighting tuning, filters (language, category, stage, verified replica, date), saved searches, and pagination; evaluate Postgres FTS limits before adding external search.
- **Tag/area governance** — canonical research areas (currently enum-like in code) and tags (user-created); merge/rename tools and admin controls.
- **Admin-managed legal pages and community announcements**.
- **Institution/team profiles** — optional affiliations, lab pages, team membership; privacy and consent controls.

## Phase 3 — ecosystem and sustainability

- **Events and hackathons** — event pages, registration, agenda, submissions linked to experiments/articles, mentoring; requires identity/RSVP and likely operational capacity.
- **Funding/grant and collaboration marketplace** — calls, applications, conflict-of-interest declarations; significant legal/ops scope.
- **Researcher directory and discovery** — richer profiles, expertise graph, opt-in contact, mentorship matching; avoid public leaderboards that incentivize quantity over rigor.
- **Reputation and recognition** — careful, non-gameable signals (replication completed, reviews, editorial picks), never raw vote counts alone; anti-gaming design.
- **API and exports** — public read API for research and citations, RSS/Atom, JSON-LD `ScholarlyArticle`, DOI/Crossref integration if appropriate.
- **Localization expansion** — community translation workflow, Spanish (Latin America) if demand exists; content language metadata already distinguishes content from UI.
- **Mobile apps/PWA** — offline reading, notifications; only if usage justifies.
- **Community governance** — moderation council, code of conduct revisions, transparency reports, dispute process.

## Architectural guardrails for future work

- Add new tables/migrations with explicit RLS and grants; never weaken the "public predicate separate from read permission" model. New public surfaces must use `app_private.post_is_public`/public RPCs or equivalent and be tested for sensitive leakage.
- Roles stay in `user_roles`; new privileged operations go through `security definer` RPCs that verify `is_staff()`/`is_admin()` and write `moderation_actions`.
- Versions/revisions stay append-only; new collaboration features should reference a version, not mutate history.
- Keep all writes server-mediated. If a future client uses Supabase directly for reads, ensure RLS covers it; don't expose service-role paths.
- Any new script/HTML upload needs MIME/magic-byte/size checks and review; avoid `rehype-raw` on user content.
- Preserve the strict bilingual message parity test; update both `messages/` files and legal fragments together.
- Update docs/security.md and AGENTS.md when adding privileged paths or changing data lifecycle (export/deletion/retention).

## Open product questions

- Who owns moderation capacity and what response-time commitments are realistic for a volunteer-run community?
- What counts as "sensitive" at the margin? A short reviewer rubric with examples should be maintained with the community.
- Should authors be able to request a second review or appeal a sensitive decision in-product? If so, design a transparent, auditable path.
- What identity/verification (if any) is appropriate to prevent sockpuppets and vote manipulation without excluding independent researchers?
- How will Portuguese and English content/UI quality be maintained as the platform grows?
- Legal entity, content licensing defaults, data retention schedule and dispute process need decisions before public launch (the source code is MIT-licensed; the demo/seed content declares its own Creative Commons licenses).
- What is the long-term sustainability model (hosting costs, moderation time, grants)? The tech stack was chosen to stay lean (Supabase + Vercel free/low tiers initially, São Paulo regions).
