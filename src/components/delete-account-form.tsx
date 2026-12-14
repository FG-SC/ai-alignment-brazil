'use client';

import {useTranslations} from 'next-intl';
import {deleteAccountAction} from '@/actions/profile';
import {initialActionState} from '@/lib/action-state';
import {useServerActionForm} from '@/lib/use-server-action-form';
import {Alert} from '@/components/ui/alert';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {Label} from '@/components/ui/label';

export function DeleteAccountForm({
  locale,
  username,
}: {
  locale: string;
  username: string;
}) {
  const t = useTranslations('Settings.account');
  const {state, pending, handleSubmit} = useServerActionForm(
    deleteAccountAction.bind(null, locale),
    initialActionState,
  );

  return (
    <section className="rounded-lg border border-[#e5c9c4] bg-[#fdf7f5] p-5 sm:p-6">
      <h2 className="font-serif text-xl font-semibold tracking-tight text-foreground">
        {t('deleteTitle')}
      </h2>
      <p className="mt-2 text-sm leading-6 text-muted-foreground">
        {t('deleteDescription')}
      </p>
      <Alert variant="danger" className="mt-4">
        {t('deleteWarning')}
      </Alert>

      <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-4">
        {state.error ? <Alert variant="danger">{state.error}</Alert> : null}
        <div>
          <Label htmlFor="delete-confirm">{t('deleteConfirmLabel')}</Label>
          <Input
            id="delete-confirm"
            name="confirm_username"
            autoComplete="off"
            spellCheck={false}
            placeholder={t('deleteConfirmPlaceholder', {username})}
            className="mt-2 max-w-sm"
            required
          />
        </div>
        <Button type="submit" variant="destructive" disabled={pending}>
          {pending ? t('deleting') : t('deleteButton')}
        </Button>
      </form>
    </section>
  );
}
