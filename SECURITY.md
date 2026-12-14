# Security policy

Alinhamento Brasil handles community accounts, research content and moderation actions. We take security and privacy reports seriously and ask that you disclose them responsibly.

## Reporting a vulnerability

**Do not open a public GitHub issue, discussion or pull request containing exploit details or sensitive production data.**

Preferred channels:

1. **[Private vulnerability reporting](https://github.com/FG-SC/ai-alignment-brazil/security/advisories/new)** on GitHub (if enabled for this repository). Use GitHub Security Advisories so details stay private until a fix is ready.
2. If private reporting is unavailable, contact the maintainers privately through the contact channel configured for the deployment (`NEXT_PUBLIC_CONTACT_EMAIL`, e.g. the address on the deployed site's privacy/guidelines pages) and ask for a secure channel.

Include:

- affected URL/component and deployment (e.g. production URL, commit/branch, local);
- a clear description of the issue and its impact;
- minimal reproduction steps or a proof of concept using test accounts/data only;
- any suggested remediation or relevant logs (redact secrets and personal data).

Please:

- give us a reasonable window to investigate and fix before public disclosure;
- avoid accessing, modifying or deleting data that is not yours; stop as soon as you have demonstrated impact;
- use your own test accounts and do not test against other users' private content;
- do not run denial-of-service, spam or destructive tests against a production deployment;
- do not disclose third-party provider vulnerabilities to us without also following the provider's responsible-disclosure process.

We will acknowledge receipt on a best-effort basis, investigate, keep you informed of progress and credit reporters if desired and appropriate. No bug bounty is currently offered. We may ask you to test a fix or keep details embargoed until users can update.

## Supported versions

Security fixes target the `main` branch and the currently deployed production site. Older commits and forks are not supported unless maintainers state otherwise. Self-hosted deployments are responsible for updating application images and the Supabase stack promptly.

## Scope

In scope (examples):

- Row Level Security bypasses, privilege escalation, forged roles/admin actions, cross-user data access or modification;
- exposure of pending sensitive research, drafts, private bookmarks/evaluations or staff-only pages;
- authentication/session issues, open redirects in auth flows, account takeover, email verification/password-reset flaws;
- account deletion/anonymization or data-export failures (e.g. another user's data exposed or retained unexpectedly);
- stored/reflected XSS via Markdown, profile fields, repository metadata or rendered content; unsafe HTML/script execution;
- upload validation bypasses (SVG/script upload, path traversal, oversized files, storage policy bypass);
- moderation/report bypasses, audit tampering, rate-limit or self-vote bypasses at the database level;
- secret exposure (service-role key, OAuth/SMTP credentials, tokens) in client bundles, logs, images or the repository.

Out of scope / known limitations (see [docs/security.md](docs/security.md) and [docs/roadmap.md](docs/roadmap.md)):

- intentional demo deployments with public fictional content and documented demo accounts (`NEXT_PUBLIC_DEMO_MODE=true`);
- missing hardening items explicitly documented as future work (e.g. no MFA, no CSP, no CAPTCHA, default English/PKCE local email templates) unless you demonstrate a concrete exploit beyond the documented residual risk;
- third-party services (Supabase Cloud, Vercel, GitHub, SMTP providers) — report those to the provider; tell us if the issue affects this app's configuration;
- social engineering, physical access, or issues requiring compromised maintainer credentials;
- vulnerabilities in demo/seed content or public GitHub repository metadata we deliberately link to (report to the repository owner/provider; we never execute repository code);
- automated scanner output without a demonstrated impact or reproduction.

## What we will not do

We will not ask for your password, production secrets or payment details. Never send real credentials or third-party personal data in a report. If you believe a secret has been exposed publicly, report it immediately and rotate it if you control it.

## Safe harbor

We support good-faith security research that follows this policy and avoids harm to users, data and availability. We will not pursue legal action against researchers who act in good faith and in accordance with this policy, applicable law and our reasonable remediation requests. This safe-harbor statement does not protect intentional harm, extortion, data exfiltration beyond what is needed to demonstrate an issue, or violations of third-party rights. If in doubt, ask us first.

## For maintainers

Follow [docs/security.md](docs/security.md) for the threat model and hardening backlog; [docs/moderation.md](docs/moderation.md) for sensitive research/abuse escalation; and [docs/deployment.md](docs/deployment.md) for production security configuration. Rotate exposed credentials immediately, preserve evidence, review audit/logs, and inform affected users where required.
