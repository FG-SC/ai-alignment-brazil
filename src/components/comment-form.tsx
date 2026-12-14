'use client';

import {useTranslations} from 'next-intl';
import {useRouter} from 'next/navigation';
import {useEffect, useId, useRef} from 'react';
import {addCommentAction} from '@/actions/social';
import {initialActionState} from '@/lib/action-state';
import {useServerActionForm} from '@/lib/use-server-action-form';
import {Alert} from '@/components/ui/alert';
import {Button} from '@/components/ui/button';
import {Textarea} from '@/components/ui/textarea';
import {FieldError} from '@/components/auth/field-error';

export function CommentForm({
  locale,
  postId,
  parentId,
  isReply = false,
}: {
  locale: string;
  postId: string;
  parentId?: string | null;
  isReply?: boolean;
}) {
  const t = useTranslations('Comments');
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const fieldId = useId();
  const {state, pending, handleSubmit} = useServerActionForm(
    addCommentAction.bind(null, locale, postId, parentId ?? null),
    initialActionState,
  );
  const errors = state.fieldErrors ?? {};

  useEffect(() => {
    if (state.ok) {
      formRef.current?.reset();
      router.refresh();
    }
  }, [state, router]);

  return (
    <form ref={formRef} onSubmit={handleSubmit} noValidate className="space-y-2.5">
      {state.error ? <Alert variant="danger">{state.error}</Alert> : null}
      <label htmlFor={fieldId} className="sr-only">
        {isReply ? t('replyPlaceholder') : t('placeholder')}
      </label>
      <Textarea
        id={fieldId}
        name="body"
        rows={isReply ? 3 : 4}
        placeholder={isReply ? t('replyPlaceholder') : t('placeholder')}
        className="min-h-20 resize-y"
        aria-invalid={errors.body ? true : undefined}
        aria-describedby={errors.body ? `${fieldId}-error` : undefined}
      />
      <FieldError id={`${fieldId}-error`} message={errors.body} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs leading-5 text-muted-foreground">
          {t('markdownHint')}
        </p>
        <Button type="submit" size="sm" disabled={pending}>
          {pending
            ? t('submitting')
            : isReply
              ? t('replySubmit')
              : t('submit')}
        </Button>
      </div>
    </form>
  );
}
