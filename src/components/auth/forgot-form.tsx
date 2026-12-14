'use client';

import {useTranslations} from 'next-intl';
import {forgotPasswordAction} from '@/actions/auth';
import {Link} from '@/i18n/navigation';
import {initialActionState} from '@/lib/action-state';
import {useServerActionForm} from '@/lib/use-server-action-form';
import {Alert} from '@/components/ui/alert';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {Label} from '@/components/ui/label';
import {FieldError} from '@/components/auth/field-error';

export function ForgotForm({locale}: {locale: string}) {
  const t = useTranslations('Auth.forgot');
  const tCommon = useTranslations('Common');
  const {state, pending, handleSubmit} = useServerActionForm(
    forgotPasswordAction.bind(null, locale),
    initialActionState,
  );
  const errors = state.fieldErrors ?? {};

  if (state.ok) {
    return (
      <div>
        <Alert variant="success">{t('sent')}</Alert>
        <Link
          href="/login"
          className="mt-6 inline-flex text-sm font-medium text-primary underline-offset-4 hover:underline"
        >
          {t('back')}
        </Link>
      </div>
    );
  }

  return (
    <div>
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {state.error ? <Alert variant="danger">{state.error}</Alert> : null}
        <div>
          <Label htmlFor="forgot-email">{t('email')}</Label>
          <Input
            id="forgot-email"
            name="email"
            type="email"
            autoComplete="email"
            inputMode="email"
            required
            className="mt-2"
            aria-invalid={errors.email ? true : undefined}
            aria-describedby={errors.email ? 'forgot-email-error' : undefined}
          />
          <FieldError id="forgot-email-error" message={errors.email} />
        </div>
        <Button type="submit" size="lg" disabled={pending} className="w-full">
          {pending ? tCommon('saving') : t('submit')}
        </Button>
      </form>

      <p className="mt-6 text-center text-sm">
        <Link
          href="/login"
          className="font-medium text-primary underline-offset-4 hover:underline"
        >
          {t('back')}
        </Link>
      </p>
    </div>
  );
}
