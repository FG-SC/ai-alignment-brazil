'use client';

import {Flag} from 'lucide-react';
import {useTranslations} from 'next-intl';
import {useState} from 'react';
import {reportContentAction} from '@/actions/social';
import {initialActionState} from '@/lib/action-state';
import {useServerActionForm} from '@/lib/use-server-action-form';
import {REPORT_REASONS} from '@/lib/types';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import {Button} from '@/components/ui/button';
import {Textarea} from '@/components/ui/textarea';
import {Label} from '@/components/ui/label';
import {Alert} from '@/components/ui/alert';
import {FieldError} from '@/components/auth/field-error';

function ReportForm({
  locale,
  targetType,
  targetId,
}: {
  locale: string;
  targetType: 'post' | 'comment';
  targetId: string;
}) {
  const t = useTranslations('Report');
  const tCommon = useTranslations('Common');
  const tReasons = useTranslations('ReportReasons');
  const {state, pending, handleSubmit} = useServerActionForm(
    reportContentAction.bind(null, locale, targetType, targetId),
    initialActionState,
  );
  const errors = state.fieldErrors ?? {};

  if (state.ok) {
    return (
      <div>
        <Alert variant="success">{t('success')}</Alert>
        <div className="mt-5 flex justify-end">
          <DialogClose asChild>
            <Button type="button" variant="outline">
              {t('close')}
            </Button>
          </DialogClose>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4">
      {state.error ? <Alert variant="danger">{state.error}</Alert> : null}

      <div>
        <Label htmlFor="report-reason">{t('reasonLabel')}</Label>
        <select
          id="report-reason"
          name="reason"
          defaultValue=""
          required
          className="mt-2 h-10 w-full rounded-md border border-input bg-card px-3 pr-8 text-sm text-foreground focus-visible:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/25"
          aria-invalid={errors.reason ? true : undefined}
          aria-describedby={errors.reason ? 'report-reason-error' : undefined}
        >
          <option value="" disabled>
            {t('reasonPlaceholder')}
          </option>
          {REPORT_REASONS.map((reason) => (
            <option key={reason} value={reason}>
              {tReasons(reason)}
            </option>
          ))}
        </select>
        <FieldError id="report-reason-error" message={errors.reason} />
      </div>

      <div>
        <Label htmlFor="report-details">{t('detailsLabel')}</Label>
        <Textarea
          id="report-details"
          name="details"
          rows={4}
          placeholder={t('detailsPlaceholder')}
          className="mt-2"
          aria-invalid={errors.details ? true : undefined}
          aria-describedby={errors.details ? 'report-details-error' : undefined}
        />
        <FieldError id="report-details-error" message={errors.details} />
      </div>

      <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
        <DialogClose asChild>
          <Button type="button" variant="outline">
            {t('close')}
          </Button>
        </DialogClose>
        <Button type="submit" disabled={pending}>
          {pending ? tCommon('saving') : t('submit')}
        </Button>
      </div>
    </form>
  );
}

export function ReportDialog({
  locale,
  targetType,
  targetId,
}: {
  locale: string;
  targetType: 'post' | 'comment';
  targetId: string;
}) {
  const t = useTranslations('Report');
  const tCommon = useTranslations('Common');
  const [open, setOpen] = useState(false);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <button
          type="button"
          className="inline-flex items-center gap-1.5 rounded-sm px-1.5 py-1 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <Flag aria-hidden="true" className="h-3.5 w-3.5" />
          {t('button')}
        </button>
      </DialogTrigger>
      <DialogContent closeLabel={tCommon('close')}>
        <DialogHeader>
          <DialogTitle>{t('title')}</DialogTitle>
          <DialogDescription>{t('description')}</DialogDescription>
        </DialogHeader>
        {open ? (
          <ReportForm
            locale={locale}
            targetType={targetType}
            targetId={targetId}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
