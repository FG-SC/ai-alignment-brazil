import {hasLocale} from 'next-intl';
import {getTranslations} from 'next-intl/server';
import {Link} from '@/i18n/navigation';
import {routing} from '@/i18n/routing';
import {
  hideReportedContentAction,
  resolveReportAction,
} from '@/actions/admin';
import {requireStaff} from '@/lib/auth';
import {formatDate} from '@/lib/format';
import {normalizeRelated} from '@/lib/post-cards';
import {createClient} from '@/lib/supabase/server';
import type {PostKind, PostModeration, PostStatus, ReportReason} from '@/lib/types';
import {Badge} from '@/components/ui/badge';
import {Alert} from '@/components/ui/alert';
import {Button} from '@/components/ui/button';
import {EmptyState} from '@/components/empty-state';

interface RawAuthor {
  display_name: string;
  username: string;
}

interface RawReportPost {
  id: string;
  slug: string;
  title: string;
  kind: PostKind;
  status: PostStatus;
  moderation_status: PostModeration;
  author: RawAuthor | RawAuthor[] | null;
}

interface RawReportComment {
  id: string;
  body: string;
  status: 'visible' | 'hidden' | 'removed';
  author: RawAuthor | RawAuthor[] | null;
  post:
    | {id: string; slug: string; title: string; kind: PostKind}
    | Array<{id: string; slug: string; title: string; kind: PostKind}>
    | null;
}

interface RawReport {
  id: string;
  reason: ReportReason;
  details: string | null;
  created_at: string;
  post_id: string | null;
  comment_id: string | null;
  reporter: RawAuthor | RawAuthor[] | null;
  post: RawReportPost | RawReportPost[] | null;
  comment: RawReportComment | RawReportComment[] | null;
}

function first(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

export default async function AdminReportsPage({
  params,
  searchParams,
}: {
  params: Promise<{locale: string}>;
  searchParams: Promise<{done?: string | string[]; error?: string | string[]}>;
}) {
  const {locale} = await params;
  if (!hasLocale(routing.locales, locale)) return null;
  const query = await searchParams;
  await requireStaff(locale, '/admin/reports');

  const [t, tReasons, tCommon, supabase] = await Promise.all([
    getTranslations({locale, namespace: 'Admin.reports'}),
    getTranslations({locale, namespace: 'ReportReasons'}),
    getTranslations({locale, namespace: 'Common'}),
    createClient(),
  ]);

  const {data, error} = await supabase
    .from('reports')
    .select(
      `id, reason, details, created_at, post_id, comment_id,
       reporter:profiles!reports_reporter_id_fkey(display_name, username),
       post:posts!reports_post_id_fkey(id, slug, title, kind, status, moderation_status, author:profiles!posts_author_id_fkey(display_name, username)),
       comment:comments!reports_comment_id_fkey(id, body, status, author:profiles!comments_author_id_fkey(display_name, username), post:posts!comments_post_id_fkey(id, slug, title, kind))`,
    )
    .eq('status', 'open')
    .order('created_at', {ascending: false});

  if (error) console.error('Admin reports query failed:', error.message);

  const reports = ((data ?? []) as RawReport[]).map((report) => ({
    ...report,
    reporter: normalizeRelated(report.reporter),
    post: normalizeRelated(report.post),
    comment: normalizeRelated(report.comment),
  }));

  const done = first(query.done);
  const flashKey: Record<string, string> = {
    resolved: 'flashResolved',
    dismissed: 'flashDismissed',
    hidden: 'flashHidden',
  };
  const flashMessage = done ? flashKey[done] : undefined;
  const hasError = Boolean(first(query.error));

  return (
    <div className="page-shell py-10 sm:py-14">
      <div className="mx-auto max-w-5xl">
        <p className="eyebrow">{t('eyebrow')}</p>
        <h1 className="mt-2 font-serif text-4xl font-semibold leading-tight tracking-[-0.025em] text-foreground">
          {t('title')}
        </h1>
        <p className="mt-3 max-w-2xl text-pretty text-sm leading-6 text-muted-foreground">
          {t('description')}
        </p>

        {flashMessage ? (
          <Alert variant="success" className="mt-6">
            {t(flashMessage)}
          </Alert>
        ) : null}
        {hasError ? (
          <Alert variant="danger" className="mt-6">
            {t('flashFailed')}
          </Alert>
        ) : null}

        {reports.length === 0 ? (
          <EmptyState
            className="mt-8"
            title={t('emptyTitle')}
            description={t('emptyDescription')}
          />
        ) : (
          <div className="mt-8 space-y-5">
            {reports.map((report) => {
              const post = report.post;
              const comment = report.comment;
              const commentAuthor = comment ? normalizeRelated(comment.author) : null;
              const reportedAuthor = comment
                ? commentAuthor
                : post
                  ? normalizeRelated(post.author)
                  : null;
              const targetPost = comment
                ? normalizeRelated(comment.post)
                : post;
              const targetHidden = comment
                ? comment.status !== 'visible'
                : post
                  ? post.moderation_status !== 'visible'
                  : false;
              const targetHref =
                targetPost && targetPost.kind !== 'discussion'
                  ? targetPost.kind === 'article'
                    ? ({
                        pathname: '/articles/[slug]',
                        params: {slug: targetPost.slug},
                      } as const)
                    : ({
                        pathname: '/experiments/[slug]',
                        params: {slug: targetPost.slug},
                      } as const)
                  : null;

              return (
                <article
                  key={report.id}
                  className="rounded-lg border border-border bg-card p-5 sm:p-6"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="warning">{tReasons(report.reason)}</Badge>
                      <Badge variant="outline">
                        {comment ? t('targetComment') : t('targetPost')}
                      </Badge>
                    </div>
                    <time
                      dateTime={report.created_at}
                      className="text-xs text-muted-foreground"
                    >
                      {t('createdAt')} {formatDate(report.created_at, locale)}
                    </time>
                  </div>

                  <div className="mt-4 space-y-3 text-sm">
                    <p className="text-muted-foreground">
                      {t('reportedBy')}:{' '}
                      <span className="font-medium text-foreground">
                        {report.reporter?.display_name ?? '—'}
                      </span>
                      {report.reporter ? (
                        <span> · @{report.reporter.username}</span>
                      ) : null}
                    </p>

                    {comment ? (
                      <div className="rounded-md border border-border bg-background p-3.5">
                        <p className="text-xs text-muted-foreground">
                          {commentAuthor?.display_name ?? tCommon('unknownAuthor')}
                          {commentAuthor ? ` · @${commentAuthor.username}` : ''}
                        </p>
                        <p className="mt-1.5 whitespace-pre-line text-sm leading-6 text-foreground">
                          {comment.body}
                        </p>
                        {targetPost ? (
                          <p className="mt-2 text-xs text-muted-foreground">
                            {t('targetComment')}:{' '}
                            {targetHref ? (
                              <Link
                                href={targetHref}
                                className="font-medium text-primary underline-offset-4 hover:underline"
                              >
                                {targetPost.title}
                              </Link>
                            ) : (
                              targetPost.title
                            )}
                          </p>
                        ) : null}
                      </div>
                    ) : post ? (
                      <div className="rounded-md border border-border bg-background p-3.5">
                        <p className="text-xs text-muted-foreground">
                          {reportedAuthor?.display_name ?? ''}
                          {reportedAuthor ? ` · @${reportedAuthor.username}` : ''}
                        </p>
                        <Link
                          href={
                            post.kind === 'article'
                              ? {
                                  pathname: '/articles/[slug]',
                                  params: {slug: post.slug},
                                }
                              : {
                                  pathname: '/experiments/[slug]',
                                  params: {slug: post.slug},
                                }
                          }
                          className="mt-1 block font-serif text-lg font-semibold leading-tight text-foreground underline-offset-4 hover:underline"
                        >
                          {post.title}
                        </Link>
                      </div>
                    ) : null}

                    {report.details ? (
                      <div>
                        <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                          {t('details')}
                        </p>
                        <p className="mt-1 whitespace-pre-line text-sm leading-6 text-secondary-foreground">
                          {report.details}
                        </p>
                      </div>
                    ) : null}
                  </div>

                  <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-border pt-4">
                    {!targetHidden ? (
                      <form
                        action={hideReportedContentAction.bind(null, locale, report.id)}
                      >
                        <Button type="submit" variant="secondary" size="sm">
                          {comment ? t('hideComment') : t('hidePost')}
                        </Button>
                      </form>
                    ) : (
                      <span className="inline-flex items-center rounded-sm border border-border bg-muted px-2 py-1 text-xs text-muted-foreground">
                        {t('alreadyHidden')}
                      </span>
                    )}
                    <form
                      action={resolveReportAction.bind(null, locale, report.id, 'resolved')}
                    >
                      <Button type="submit" variant="outline" size="sm">
                        {t('resolve')}
                      </Button>
                    </form>
                    <form
                      action={resolveReportAction.bind(null, locale, report.id, 'dismissed')}
                    >
                      <Button type="submit" variant="ghost" size="sm">
                        {t('dismiss')}
                      </Button>
                    </form>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
