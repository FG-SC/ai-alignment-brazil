'use server';

import {revalidatePath} from 'next/cache';
import {redirect} from 'next/navigation';
import {getPathname} from '@/i18n/navigation';
import {routing, type AppLocale} from '@/i18n/routing';
import {getSessionContext} from '@/lib/auth';
import {APP_ROLES, type AppRole} from '@/lib/types';

type AdminPath = '/admin/content' | '/admin/reports' | '/admin/people';

function resolveLocale(locale: string): AppLocale {
  return routing.locales.includes(locale as AppLocale)
    ? (locale as AppLocale)
    : routing.defaultLocale;
}

function finish(
  locale: string,
  pathname: AdminPath,
  query: Record<string, string>,
): never {
  revalidatePath('/', 'layout');
  return redirect(
    getPathname({
      locale: resolveLocale(locale),
      href: {pathname, query},
    }),
  );
}

export async function featurePostAction(
  locale: string,
  postId: string,
  featured: boolean,
  _formData?: FormData,
) {
  const {supabase} = await getSessionContext();
  const {error} = await supabase.rpc('admin_set_featured', {
    p_post_id: postId,
    p_featured: featured,
  });
  finish(
    locale,
    '/admin/content',
    error ? {error: 'action'} : {done: featured ? 'featured' : 'unfeatured'},
  );
}

export async function moderatePostAction(
  locale: string,
  postId: string,
  moderation: 'visible' | 'hidden' | 'removed',
  _formData?: FormData,
) {
  const {supabase} = await getSessionContext();
  const {error} = await supabase.rpc('admin_moderate_post', {
    p_post_id: postId,
    p_moderation: moderation,
  });
  const done =
    moderation === 'hidden'
      ? 'hidden'
      : moderation === 'removed'
        ? 'removed'
        : 'restored';
  finish(
    locale,
    '/admin/content',
    error ? {error: 'action'} : {done},
  );
}

export async function approveSensitiveAction(
  locale: string,
  postId: string,
  approve: boolean,
  _formData?: FormData,
) {
  const {supabase} = await getSessionContext();
  const {error} = await supabase.rpc('admin_approve_sensitive', {
    p_post_id: postId,
    p_approve: approve,
  });
  finish(
    locale,
    '/admin/content',
    error
      ? {error: 'action'}
      : {done: approve ? 'sensitiveApproved' : 'sensitiveRevoked'},
  );
}

export async function resolveReportAction(
  locale: string,
  reportId: string,
  status: 'resolved' | 'dismissed',
  _formData?: FormData,
) {
  const {supabase} = await getSessionContext();
  const {error} = await supabase.rpc('admin_resolve_report', {
    p_report_id: reportId,
    p_status: status,
    p_resolution_note: null,
  });
  finish(
    locale,
    '/admin/reports',
    error ? {error: 'action'} : {done: status},
  );
}

export async function hideReportedContentAction(
  locale: string,
  reportId: string,
  _formData?: FormData,
) {
  const {supabase} = await getSessionContext();
  const {data: report, error: reportError} = await supabase
    .from('reports')
    .select('id, post_id, comment_id')
    .eq('id', reportId)
    .maybeSingle();

  if (reportError || !report) {
    finish(locale, '/admin/reports', {error: 'action'});
  }

  let moderationError: {message?: string} | null = null;
  if (report.comment_id) {
    const result = await supabase.rpc('admin_moderate_comment', {
      p_comment_id: report.comment_id,
      p_status: 'hidden',
    });
    moderationError = result.error;
  } else if (report.post_id) {
    const result = await supabase.rpc('admin_moderate_post', {
      p_post_id: report.post_id,
      p_moderation: 'hidden',
    });
    moderationError = result.error;
  }

  if (moderationError) {
    finish(locale, '/admin/reports', {error: 'action'});
  }

  const {error: resolveError} = await supabase.rpc('admin_resolve_report', {
    p_report_id: reportId,
    p_status: 'resolved',
    p_resolution_note: null,
  });

  finish(
    locale,
    '/admin/reports',
    resolveError ? {error: 'action'} : {done: 'hidden'},
  );
}

export async function setRoleAction(
  locale: string,
  profileId: string,
  formData: FormData,
) {
  const rawRole = String(formData.get('role') ?? '');
  const role = APP_ROLES.includes(rawRole as AppRole)
    ? (rawRole as AppRole)
    : null;

  if (!role) {
    finish(locale, '/admin/people', {error: 'role'});
  }

  const {supabase} = await getSessionContext();
  const {error} = await supabase.rpc('admin_set_role', {
    p_profile_id: profileId,
    p_role: role,
  });

  finish(
    locale,
    '/admin/people',
    error ? {error: 'role'} : {done: 'role'},
  );
}
