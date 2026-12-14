'use client';

import {Code2} from 'lucide-react';
import {useTranslations} from 'next-intl';
import {signInAction} from '@/actions/auth';
import {Link} from '@/i18n/navigation';
import {initialActionState} from '@/lib/action-state';
import {useServerActionForm} from '@/lib/use-server-action-form';
import {Alert} from '@/components/ui/alert';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {Label} from '@/components/ui/label';
import {FieldError} from '@/components/auth/field-error';

export function LoginForm({
  locale,
  next,
  githubHref,
}: {
  locale: string;
  next?: string;
  githubHref?: string | null;
}) {
  const t = useTranslations('Auth.login');
  const tCommon = useTranslations('Common');
  const {state, pending, handleSubmit} = useServerActionForm(
    signInAction.bind(null, locale),
    initialActionState,
  );
  const errors = state.fieldErrors ?? {};

  return (
    <div>
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {state.error ? <Alert variant="danger">{state.error}</Alert> : null}
        {next ? <input type="hidden" name="next" value={next} /> : null}

        <div>
          <Label htmlFor="login-email">{t('email')}</Label>
          <Input
            id="login-email"
            name="email"
            type="email"
            autoComplete="email"
            inputMode="email"
            required
            className="mt-2"
            aria-invalid={errors.email ? true : undefined}
            aria-describedby={errors.email ? 'login-email-error' : undefined}
          />
          <FieldError id="login-email-error" message={errors.email} />
        </div>

        <div>
          <div className="flex items-center justify-between gap-3">
            <Label htmlFor="login-password">{t('password')}</Label>
            <Link
              href="/forgot-password"
              className="text-xs font-medium text-primary underline-offset-4 hover:underline"
            >
              {t('forgotPassword')}
            </Link>
          </div>
          <Input
            id="login-password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
            className="mt-2"
            aria-invalid={errors.password ? true : undefined}
            aria-describedby={errors.password ? 'login-password-error' : undefined}
          />
          <FieldError id="login-password-error" message={errors.password} />
        </div>

        <Button type="submit" size="lg" disabled={pending} className="w-full">
          {pending ? tCommon('saving') : t('submit')}
        </Button>
      </form>

      {githubHref ? (
        <>
          <div className="my-5 flex items-center gap-3 text-xs uppercase tracking-widest text-muted-foreground">
            <span className="h-px flex-1 bg-border" />
            {t('or')}
            <span className="h-px flex-1 bg-border" />
          </div>
          <a
            href={githubHref}
            className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-md border border-input bg-card text-sm font-medium text-foreground transition-colors hover:bg-muted"
          >
            <Code2 aria-hidden="true" className="h-4 w-4" />
            {t('github')}
          </a>
        </>
      ) : null}

      <p className="mt-6 text-center text-sm text-muted-foreground">
        {t('noAccount')}{' '}
        <Link
          href="/register"
          className="font-medium text-primary underline-offset-4 hover:underline"
        >
          {t('registerLink')}
        </Link>
      </p>
    </div>
  );
}
