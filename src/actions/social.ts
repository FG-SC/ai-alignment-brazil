'use server';

import {getTranslations} from 'next-intl/server';
import {revalidatePath} from 'next/cache';
import {routing, type AppLocale} from '@/i18n/routing';
import type {ActionState} from '@/lib/action-state';
import {getSessionContext} from '@/lib/auth';
import {createClient} from '@/lib/supabase/server';
import {
  commentSchema,
  fieldErrorsFromZod,
  reportSchema,
} from '@/lib/validation';

function resolveLocale(locale: string): AppLocale {
  return routing.locales.includes(locale as AppLocale)
    ? (locale as AppLocale)
    : routing.defaultLocale;
}

export async function voteAction(postId: string, value: number) {
  if (value !== 1 && value !== -1) return;
  if (!postId) return;

  const {supabase, profile} = await getSessionContext();
  if (!profile) return;

  const {data: existing, error: existingError} = await supabase
    .from('votes')
    .select('value')
    .eq('post_id', postId)
    .eq('profile_id', profile.id)
    .maybeSingle();

  if (existingError) {
    console.error('Vote lookup failed:', existingError.message);
    return;
  }

  let error: {message?: string} | null = null;
  if (existing && existing.value === value) {
    ({error} = await supabase
      .from('votes')
      .delete()
      .eq('post_id', postId)
      .eq('profile_id', profile.id));
  } else if (existing) {
    // Explicit UPDATE avoids upsert's ON CONFLICT update needing privileges on
    // the key columns, which are intentionally not granted to members.
    ({error} = await supabase
      .from('votes')
      .update({value})
      .eq('post_id', postId)
      .eq('profile_id', profile.id));
  } else {
    ({error} = await supabase
      .from('votes')
      .insert({post_id: postId, profile_id: profile.id, value}));
  }

  if (error) {
    console.error('Vote failed:', error.message);
    return;
  }

  revalidatePath('/', 'layout');
}

export async function addCommentAction(
  locale: string,
  postId: string,
  parentId: string | null,
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const safeLocale = resolveLocale(locale);
  const [tErrors, tValidation] = await Promise.all([
    getTranslations({locale: safeLocale, namespace: 'Errors'}),
    getTranslations({locale: safeLocale, namespace: 'Validation'}),
  ]);

  const parsed = commentSchema.safeParse({
    body: String(formData.get('body') ?? ''),
  });
  if (!parsed.success) {
    return {
      ok: false,
      error: tErrors('invalidFields'),
      fieldErrors: fieldErrorsFromZod(parsed.error, (key) => tValidation(key)),
    };
  }

  const {supabase, profile} = await getSessionContext();
  if (!profile) return {ok: false, error: tErrors('authRequired')};

  const {error} = await supabase.from('comments').insert({
    post_id: postId,
    author_id: profile.id,
    parent_id: parentId || null,
    body: parsed.data.body,
  });

  if (error) {
    const message = (error.message || '').toLowerCase();
    return {
      ok: false,
      error: message.includes('rate limit')
        ? tErrors('rateLimited')
        : tErrors('commentSaveFailed'),
    };
  }

  revalidatePath('/', 'layout');
  return {ok: true};
}

export async function deleteCommentAction(commentId: string) {
  if (!commentId) return;
  const supabase = await createClient();
  const {
    data: {user},
  } = await supabase.auth.getUser();
  if (!user) return;

  const {error} = await supabase
    .from('comments')
    .update({deleted_at: new Date().toISOString()})
    .eq('id', commentId);

  if (error) {
    console.error('Comment delete failed:', error.message);
    return;
  }
  revalidatePath('/', 'layout');
}

export async function reportContentAction(
  locale: string,
  targetType: 'post' | 'comment',
  targetId: string,
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const safeLocale = resolveLocale(locale);
  const [tErrors, tValidation] = await Promise.all([
    getTranslations({locale: safeLocale, namespace: 'Errors'}),
    getTranslations({locale: safeLocale, namespace: 'Validation'}),
  ]);

  const parsed = reportSchema.safeParse({
    reason: String(formData.get('reason') ?? ''),
    details: String(formData.get('details') ?? ''),
  });
  if (!parsed.success) {
    return {
      ok: false,
      error: tErrors('invalidFields'),
      fieldErrors: fieldErrorsFromZod(parsed.error, (key) => tValidation(key)),
    };
  }

  const {supabase, profile} = await getSessionContext();
  if (!profile) return {ok: false, error: tErrors('authRequired')};

  const {error} = await supabase.from('reports').insert({
    reporter_id: profile.id,
    post_id: targetType === 'post' ? targetId : null,
    comment_id: targetType === 'comment' ? targetId : null,
    reason: parsed.data.reason,
    details: parsed.data.details || null,
  });

  if (error) {
    if (error.code === '23505') {
      return {ok: false, error: tErrors('duplicateReport')};
    }
    const message = (error.message || '').toLowerCase();
    return {
      ok: false,
      error: message.includes('rate limit')
        ? tErrors('rateLimited')
        : tErrors('reportCreateFailed'),
    };
  }

  return {ok: true};
}
