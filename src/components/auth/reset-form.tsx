'use client';

import {useTranslations} from 'next-intl';
import {type FormEvent, useActionState, useState} from 'react';
import {resetPasswordAction} from '@/actions/auth';
import {initialActionState} from '@/lib/action-state';
import {Alert} from '@/components/ui/alert';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {Label} from '@/components/ui/label';
import {FieldError} from '@/components/auth/field-error';

export function ResetForm({locale}: {locale: string}) {
  const t = useTranslations('Auth.reset');
  const tValidation = useTranslations('Validation');
  const tCommon = useTranslations('Common');
  const [state, formAction, pending] = useActionState(
    resetPasswordAction.bind(null, locale),
    initialActionState,
  );
  const [localError, setLocalError] = useState<string | null>(null);
  const errors = state.fieldErrors ?? {};

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    const formData = new FormData(event.currentTarget);
    if (formData.get('password') !== formData.get('confirm_password')) {
      event.preventDefault();
      setLocalError(tValidation('passwordMismatch'));
      return;
    }
    setLocalError(null);
  }

  return (
    <form action={formAction} onSubmit={handleSubmit} noValidate className="space-y-4">
      {state.error ? <Alert variant="danger">{state.error}</Alert> : null}
      {localError ? <Alert variant="danger">{localError}</Alert> : null}

      <div>
        <Label htmlFor="reset-password">{t('password')}</Label>
        <Input
          id="reset-password"
          name="password"
          type="password"
          autoComplete="new-password"
          required
          className="mt-2"
          aria-invalid={errors.password ? true : undefined}
          aria-describedby={
            errors.password ? 'reset-password-error' : 'reset-password-hint'
          }
        />
        {errors.password ? (
          <FieldError id="reset-password-error" message={errors.password} />
        ) : (
          <p
            id="reset-password-hint"
            className="mt-1.5 text-xs leading-5 text-muted-foreground"
          >
            {t('passwordHint')}
          </p>
        )}
      </div>

      <div>
        <Label htmlFor="reset-confirm">{t('confirmPassword')}</Label>
        <Input
          id="reset-confirm"
          name="confirm_password"
          type="password"
          autoComplete="new-password"
          required
          className="mt-2"
          aria-invalid={localError ? true : undefined}
          aria-describedby={localError ? 'reset-confirm-error' : undefined}
        />
        <FieldError id="reset-confirm-error" message={localError ?? undefined} />
      </div>

      <Button type="submit" size="lg" disabled={pending} className="w-full">
        {pending ? tCommon('saving') : t('submit')}
      </Button>
    </form>
  );
}
