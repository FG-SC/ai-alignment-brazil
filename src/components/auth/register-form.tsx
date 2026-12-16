'use client';

import {Code2} from 'lucide-react';
import {useTranslations} from 'next-intl';
import {signUpAction} from '@/actions/auth';
import {Link} from '@/i18n/navigation';
import {initialActionState} from '@/lib/action-state';
import {useServerActionForm} from '@/lib/use-server-action-form';
import {Alert} from '@/components/ui/alert';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {Label} from '@/components/ui/label';
import {FieldError} from '@/components/auth/field-error';

export function RegisterForm({
  locale,
  githubHref,
}: {
  locale: string;
  githubHref?: string | null;
}) {
  const t = useTranslations('Auth.register');
  const tLogin = useTranslations('Auth.login');
  const tCommon = useTranslations('Common');
  const {state, pending, handleSubmit} = useServerActionForm(
    signUpAction.bind(null, locale),
    initialActionState,
  );
  const errors = state.fieldErrors ?? {};

  return (
    <div>
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {state.error ? <Alert variant="danger">{state.error}</Alert> : null}

        <div>
          <Label htmlFor="register-name">{t('displayName')}</Label>
          <Input
            id="register-name"
            name="display_name"
            autoComplete="name"
            required
            className="mt-2"
            aria-invalid={errors.display_name ? true : undefined}
            aria-describedby={
              errors.display_name ? 'register-name-error' : undefined
            }
          />
          <FieldError id="register-name-error" message={errors.display_name} />
        </div>

        <div>
          <Label htmlFor="register-username">{t('username')}</Label>
          <Input
            id="register-username"
            name="username"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            required
            className="mt-2"
            aria-invalid={errors.username ? true : undefined}
            aria-describedby={
              errors.username ? 'register-username-error' : 'register-username-hint'
            }
          />
          {errors.username ? (
            <FieldError id="register-username-error" message={errors.username} />
          ) : (
            <p
              id="register-username-hint"
              className="mt-1.5 text-xs leading-5 text-muted-foreground"
            >
              {t('usernameHint')}
            </p>
          )}
        </div>

        <div>
          <Label htmlFor="register-email">{t('email')}</Label>
          <Input
            id="register-email"
            name="email"
            type="email"
            autoComplete="email"
            inputMode="email"
            required
            className="mt-2"
            aria-invalid={errors.email ? true : undefined}
            aria-describedby={errors.email ? 'register-email-error' : undefined}
          />
          <FieldError id="register-email-error" message={errors.email} />
        </div>

        <div>
          <Label htmlFor="register-password">{t('password')}</Label>
          <Input
            id="register-password"
            name="password"
            type="password"
            autoComplete="new-password"
            required
            className="mt-2"
            aria-invalid={errors.password ? true : undefined}
            aria-describedby={
              errors.password
                ? 'register-password-error'
                : 'register-password-hint'
            }
          />
          {errors.password ? (
            <FieldError id="register-password-error" message={errors.password} />
          ) : (
            <p
              id="register-password-hint"
              className="mt-1.5 text-xs leading-5 text-muted-foreground"
            >
              {t('passwordHint')}
            </p>
          )}
        </div>

        <Button type="submit" size="lg" disabled={pending} className="w-full">
          {pending ? tCommon('saving') : t('submit')}
        </Button>

        <p className="text-xs leading-5 text-muted-foreground">
          {t('terms')}{' '}
          <Link
            href="/terms"
            className="font-medium text-primary underline-offset-4 hover:underline"
          >
            {t('termsLink')}
          </Link>{' '}
          ·{' '}
          <Link
            href="/privacy"
            className="font-medium text-primary underline-offset-4 hover:underline"
          >
            {t('privacyLink')}
          </Link>
        </p>
      </form>

      {githubHref ? (
        <>
          <div className="my-5 flex items-center gap-3 text-xs uppercase tracking-widest text-muted-foreground">
            <span className="h-px flex-1 bg-border" />
            {tLogin('or')}
            <span className="h-px flex-1 bg-border" />
          </div>
          <a
            href={githubHref}
            className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-md border border-input bg-card text-sm font-medium text-foreground transition-colors hover:bg-muted"
          >
            <Code2 aria-hidden="true" className="h-4 w-4" />
            {tLogin('github')}
          </a>
        </>
      ) : null}

      <p className="mt-6 text-center text-sm text-muted-foreground">
        {t('alreadyAccount')}{' '}
        <Link
          href="/login"
          className="font-medium text-primary underline-offset-4 hover:underline"
        >
          {t('loginLink')}
        </Link>
      </p>
    </div>
  );
}
