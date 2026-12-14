'use client';

import {useTranslations} from 'next-intl';
import {resendVerificationAction} from '@/actions/auth';
import {initialActionState} from '@/lib/action-state';
import {useServerActionForm} from '@/lib/use-server-action-form';
import {Alert} from '@/components/ui/alert';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {Label} from '@/components/ui/label';
import {FieldError} from '@/components/auth/field-error';

export function ResendForm({
  locale,
  defaultEmail,
}: {
  locale: string;
  defaultEmail?: string;
}) {
  const t = useTranslations('Auth.verify');
  const tCommon = useTranslations('Common');
  const {state, pending, handleSubmit} = useServerActionForm(
    resendVerificationAction.bind(null, locale),
    initialActionState,
  );
  const errors = state.fieldErrors ?? {};

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4">
      {state.error ? <Alert variant="danger">{state.error}</Alert> : null}
      {state.ok && state.message ? (
        <Alert variant="success">{state.message}</Alert>
      ) : null}
      <div>
        <Label htmlFor="verify-email">{t('email')}</Label>
        <Input
          id="verify-email"
          name="email"
          type="email"
          autoComplete="email"
          inputMode="email"
          defaultValue={defaultEmail}
          placeholder="pesquisa@exemplo.org"
          required
          className="mt-2"
          aria-invalid={errors.email ? true : undefined}
          aria-describedby={errors.email ? 'verify-email-error' : undefined}
        />
        <FieldError id="verify-email-error" message={errors.email} />
      </div>
      <Button type="submit" variant="outline" disabled={pending}>
        {pending ? tCommon('saving') : t('resend')}
      </Button>
    </form>
  );
}
