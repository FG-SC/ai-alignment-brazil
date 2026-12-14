# Auth email templates

These are the production templates for Supabase Auth emails. They are stored in the Supabase project configuration (Authentication → Email Templates); this folder is the versioned source of truth for the deployment.

- [`confirmation.html`](confirmation.html) — sign-up confirmation (`type=email`).
- [`recovery.html`](recovery.html) — password recovery (`type=recovery`).

Both templates:

- use `{{ .RedirectTo }}` plus `token_hash` and `type`, so links work across browsers/devices and do not depend on the PKCE verifier cookie;
- render pt-BR by default and English when `user_metadata.language` is `en`;
- link back to the app's `/auth/callback` route, which exchanges the token hash, sets the session and redirects to the validated `next` path.

The app's server actions always supply an `emailRedirectTo` built from `/auth/callback?next=...`. Do not remove that redirect target without updating the templates. Generic deployment guidance and the shorter starting snippets are in [docs/deployment.md](../deployment.md#14-localized-cross-device-email-templates-recommended).

## Subjects used in production

- Confirmation: `Confirme seu e-mail / Confirm your email — Alinhamento Brasil`
- Recovery: `Redefina sua senha / Reset your password — Alinhamento Brasil`

## Applying them

In Supabase Dashboard → Authentication → Email Templates, paste the HTML into **Confirm signup** and **Reset password**, and set the corresponding subjects. Alternatively, apply them with the Management API:

```bash
curl -X PATCH "https://api.supabase.com/v1/projects/$SUPABASE_PROJECT_REF/config/auth" \
  -H "Authorization: Bearer $SUPABASE_ACCESS_TOKEN" \
  -H "Content-Type: application/json" \
  --data-binary @- <<'JSON'
{
  "mailer_subjects_confirmation": "Confirme seu e-mail / Confirm your email — Alinhamento Brasil",
  "mailer_templates_confirmation_content": "<contents of confirmation.html>",
  "mailer_subjects_recovery": "Redefina sua senha / Reset your password — Alinhamento Brasil",
  "mailer_templates_recovery_content": "<contents of recovery.html>"
}
JSON
```

Supabase Auth caches compiled templates. Allow up to about ten minutes after changing them before testing; if an email still uses the built-in template, check **Auth Logs** for `templatemailer_template_body_parse_error` (GoTrue falls back to valid default content on template parse errors).

## Testing checklist

1. Sign up with a real inbox (use a plus-address for smoke tests), receive the confirmation email, open it on a different browser/device, and confirm the account lands signed in.
2. Request a password reset, open the email in another browser/device, set a new password and sign in with it.
3. Verify both pt-BR and English accounts; unknown or absent `language` metadata falls back to pt-BR.
4. Confirm that expired/used links show the app's error state and do not grant a session.
5. Delete any smoke-test users/profiles after the test.

The current live deployment uses these templates with a Gmail SMTP relay; see [README.md](../../README.md#current-public-deployment) for current operational caveats.
