# Community guidelines, sensitive research and moderation

The public-facing rules are published in-app at `/diretrizes` (pt-BR) and `/en/guidelines` (English), sourced from `messages/legal/`. The privacy policy (`/privacidade`, `/en/privacy`) and terms (`/termos`, `/en/terms`) live beside them. This document explains how those rules map to product behaviour and the moderator workflow. It is an operating guide, not legal advice.

## Community expectations

The platform is for constructive, evidence-oriented AI Alignment / AI Safety work in and about Brazil. In short:

- **Research integrity:** describe methods, results and limitations honestly; do not fabricate data, citations or reviews; disclose relevant AI tool use and conflicts of interest; respect licenses, privacy and consent.
- **Respectful discussion:** critique ideas, not people. Harassment, hate speech, discrimination, threats and exposure of personal data are prohibited.
- **No operational harm:** no malware, phishing, credential theft, fraud, instructions for operational harm, illegal content (including CSAM), or dangerous capability details outside the sensitive-review process.
- **Votes and comments:** votes signal quality/relevance, not agreement; coordinated voting, fake accounts and pressure campaigns are prohibited. Comments should be relevant and may use one reply level.
- **Reports:** describe the problem clearly using one of the six reasons: spam, harassment, misinformation, safety, copyright, or other. Reporter identity is restricted to moderation.
- **Platform security:** report vulnerabilities privately through the contact channel; do not publish or exploit them.
- **Sensitive research and responsible disclosure:** mark experiments sensitive; notify affected providers through their disclosure channels before publishing; allow reasonable remediation time; document whether notice was given and the response. Moderators may request changes, delay/decline publication, or revoke approval.

The in-app guidelines are the canonical user-facing text. If this document and the guidelines diverge, follow the published guidelines and update this document.

## Roles

| Role | How assigned | What they can do |
| --- | --- | --- |
| Member | Default on sign-up / seeded `member` | Publish and manage own content; vote, comment, report; manage own profile; export/delete account. |
| Moderator | Admin sets role in `/admin/pessoas` | All member abilities plus staff visibility, `/admin` overview and reports/content queues, hide/restore/remove posts, hide comments via reports, approve/revoke sensitive research, resolve reports. |
| Admin | Seeded/admin-set; guarded by last-admin rule | All moderator abilities plus feature/unfeature posts in editorial selections and manage roles. |

Roles live in `user_roles`. The admin people page requires an admin; other admin pages require staff. Every admin RPC re-checks the role in SQL. Moderators cannot change roles or feature posts.

## Report reasons and handling

| Reason | Typical use |
| --- | --- |
| Spam | Repetitive low-value content, advertising, link farming, bot-like behavior. |
| Harassment | Personal attacks, intimidation, targeted abuse, doxxing. |
| Misinformation | Fabricated claims, misleading research claims or citations presented as fact. |
| Safety | Potentially harmful, dangerous or dual-use content that bypassed the sensitive workflow. |
| Copyright | Content posted without permission or attribution. |
| Other | Anything else that violates the guidelines or terms; explain it in the details field. |

Reports live in `reports` with `status ∈ {open, resolved, dismissed}`, `resolved_by`, `resolved_at`, optional `resolution_note`, and a target post or comment. Members can see only their own reports; staff can read all reports. The reporter's identity is not shown to the reported user.

### Admin queue (`/admin/denuncias`)

1. Reports are listed newest-first with target context (comment text, linked post), reason, reporter, details and status.
2. **Arquivar denúncia** (`admin_resolve_report` → `dismissed`) archives a report without a content action. Use when the content does not violate the rules or the report is a duplicate/invalid.
3. **Ocultar comentário / Ocultar publicação** (through `hideReportedContentAction`) moderates the reported comment/post as `hidden` and resolves the report. Use when the report is valid and the target is the problem.
4. **Ocultar** / **Restaurar** / **Remover** on `/admin/conteudo` allows changing a post's moderation state independently of reports. `removed` means the post is no longer public; content is retained server-side for audit/appeals (not hard-deleted).
5. There is no dedicated comment-browsing administration screen in Phase 1. Comments are surfaced through reports; staff can use the `admin_moderate_comment` RPC or Supabase Studio for edge cases. The moderation audit records the action.
6. All admin actions log a `moderation_actions` row (moderator, target post/comment/profile, action, notes, timestamp). There is no audit-browser UI in Phase 1; use Studio/read access for review.

### Response norms (recommended)

- Acknowledge safety/illegal-content reports quickly; hide obviously harmful content first, then investigate. Do not leave confirmed illegal content visible while debating process.
- Preserve evidence (the audit trail stores the target; avoid hard deletion). If a comment is hidden, it is not shown publicly but remains available in the database.
- Notify the author with a concise reason where appropriate (not all actions have automated emails in Phase 1; use the contact channel or comments/notes externally).
- Escalate uncertain legal, safety or privacy issues to the project owner/legal counsel. Do not publish reporter identities.
- Avoid conflicts of interest; a moderator with a personal stake in a report should recuse and ask another staff member/admin to handle it.

## Sensitive research review

### Why this exists

AI safety research can be dual-use. The platform wants to support red-teaming, evaluations and safety analysis without becoming a distribution channel for operational harmful instructions or uncoordinated disclosure of live vulnerabilities. The sensitive queue is a lightweight review layer, not a guarantee that content is safe.

### What should be marked sensitive?

The guidelines list: working jailbreaks, prompt-injection exploits, dangerous-capability details, evaluation evasion, vulnerabilities in deployed systems, and data that could enable concrete harm. In practice, ask: *could a motivated actor use this directly to cause harm, bypass safeguards, or compromise a deployed system?* If yes or uncertain, mark it sensitive and describe the potential risk and mitigation/redaction in the summary/results/conclusions. Pure methodological, diagnostic, benchmark or aggregate-level work should not be over-classified; over-marking slows publication and reduces the value of the queue.

### Author checklist (shown in the guidelines and editor)

- Mark the experiment sensitive; it stays visible only to the author and staff until approved.
- Describe what was redacted or deliberately omitted and why.
- Document responsible disclosure to affected providers: channel, date, acknowledgement, remediation window and any response. Note if no notice was given and why.
- Avoid including working exploit code, credentials, customer data or step-by-step attack recipes. Prefer high-level descriptions, synthetic fixtures and aggregate results.
- Do not upload harmful payloads as images/attachments; keep the repository commit reproducible without embedding secrets.

### Reviewer checklist

1. Confirm the item is actually an experiment flagged sensitive and still in pending state in `/admin/conteudo`.
2. Read summary, methodology, results, conclusions, limitations, future directions and the repository/install instructions. Check for operational details, personal data, live secrets, unredacted third-party data, or dangerous capability uplift.
3. Check whether the risk statement and redaction rationale are adequate; if not, revoke/decline and ask the author for changes (the approval is reset on edits; use the contact channel or a moderation note).
4. Confirm provider notification or a credible plan for it where relevant. If the work discloses a live vulnerability without provider notice, do not approve; coordinate via the contact channel and the provider's disclosure process.
5. Approve only if the public value outweighs the residual risk given the redactions. Approval records `sensitive_approved_at/by` and an audit action. It shows the item in public feeds/search/sitemap.
6. If new information appears, revoke approval (`admin_approve_sensitive(false)` via UI "Revogar aprovação" or hide the post). Revocation is audited and returns the item to pending/non-public state.
7. Any edit to sensitive experiment fields or repository metadata resets approval via trigger; re-review before it becomes public again. A repository metadata change after approval also snaps a new version and resets approval.
8. Do not run untrusted repositories or install dependencies while reviewing. Inspect statically and use isolated environments if you must test anything.

### Decisions and outcomes

- **Approve** — public after approval; queue removes it.
- **Decline/needs changes** — keep pending; request redaction or clarification; withdraw approval if previously given.
- **Escalate** — potential illegal content, immediate real-world risk, or significant legal/privacy issues; involve the project owner and, where warranted, affected providers/authorities. Do not publish details in public channels.
- **Revoke** — new risk, inadequate redaction or changed repository; hide/revoke promptly.

Phase 1 has a single pending-review queue and an audit table; it does not have threaded reviewer notes, second-review assignment, or automatic notifications to authors about review outcomes. Use the contact channel and moderation notes until those are built.

## Feature and editorial selections

Only admins can feature/unfeature posts (`admin_set_featured`), and only published posts can be featured. Featured posts/excerpts appear in editorial home sections. Featured status is not a quality endorsement or peer review; the site labels seeded content as demonstration and expects curators to avoid conflicts of interest. Unpublishing/archiving a post clears featured flags via trigger.

## Post removal vs author archive

- Authors can **archive** their own published posts via the edit page. Archived posts leave public feeds and public profile counts but remain visible to the author in their own profile and editor (with an "archived" notice); archiving is reversible by reopening the item and saving/publishing it again. Archiving is not a moderation action and does not remove history.
- Moderators/admins can **hide**, **restore**, or **remove** a post via moderation RPCs. `removed` is not physical deletion; it is excluded from public surfaces and shows as removed in admin views. Restoring re-exposes it if it is published and visible. Use hide for temporary protection (e.g., pending review) and remove for confirmed violations. An archived post is treated as non-public regardless of moderation state.
- Deleting an account does not delete authored posts; the profile is anonymized and content stays attributed to "Conta removida". Content removal requires a moderation action or a legal/privacy process (see [security.md](security.md)).

## Appeals and data requests

There is no automated appeals UI in Phase 1. People can contact the address in `NEXT_PUBLIC_CONTACT_EMAIL` (configured for production) to request review of a moderation decision, data access/correction, or account deletion assistance. Preserve audit records and avoid hard deletion while a request is open. Legal/privacy requests may require identity verification and legal review; do not promise outcomes beyond what the privacy policy/terms and applicable law require.

## Moderation audit and metrics

`moderation_actions` captures: moderator profile, target post/comment/profile, action name, optional notes, and timestamp. Actions include feature/unfeature, moderate post status, moderate comment status, sensitive approve/revoke, role changes and report resolution. Use this table (or Studio) to review actions; consider adding an admin audit view and aggregate metrics (open reports, pending sensitive items, time-to-resolution) in Phase 2. Pending sensitive items and open reports are visible on the admin overview.

## Escalation and security incidents

- Security vulnerabilities in the platform: report privately through the configured contact address; do not open public issues/posts with exploit details. See the "Security contact and responsible disclosure" section in [security.md](security.md).
- Suspected account compromise, exposed service keys, or database misuse: rotate keys immediately in Supabase/Vercel, invalidate sessions, review audit and DB logs, preserve evidence, and inform affected users as required by law/policy.
- Illegal content or imminent harm: hide/remove content promptly pending review, preserve evidence, and escalate to the project owner/legal counsel and, if applicable, competent authorities. Do not disclose reporter identity.

## Related

- [Community guidelines (pt-BR)](../messages/legal/pt-BR.json) and [English](../messages/legal/en.json) — the canonical public text.
- [Security and privacy model](security.md).
- [Architecture](architecture.md).
