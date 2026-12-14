import {Eye, EyeOff, RotateCcw, ShieldCheck, Star, Trash2} from 'lucide-react';
import {hasLocale} from 'next-intl';
import {getTranslations} from 'next-intl/server';
import {Link} from '@/i18n/navigation';
import {routing} from '@/i18n/routing';
import {
  approveSensitiveAction,
  featurePostAction,
  moderatePostAction,
} from '@/actions/admin';
import {requireStaff} from '@/lib/auth';
import {normalizeRelated} from '@/lib/post-cards';
import {createClient} from '@/lib/supabase/server';
import type {
  PostKind,
  PostModeration,
  PostStatus,
  ResearchCategory,
} from '@/lib/types';
import {Badge} from '@/components/ui/badge';
import {Alert} from '@/components/ui/alert';
import {Button, buttonVariants} from '@/components/ui/button';

interface RawAuthor {
  display_name: string;
  username: string;
}

interface RawExperimentInfo {
  sensitive?: boolean | null;
  sensitive_approved_at?: string | null;
}

interface RawContentPost {
  id: string;
  slug: string;
  kind: PostKind;
  title: string;
  status: PostStatus;
  moderation_status: PostModeration;
  is_featured: boolean;
  is_demo: boolean;
  updated_at: string;
  created_at: string;
  author: RawAuthor | RawAuthor[] | null;
  experiment: RawExperimentInfo | RawExperimentInfo[] | null;
}

interface RawPendingSensitive {
  post_id: string;
  summary: string;
  category: ResearchCategory;
  post:
    | {
        id: string;
        slug: string;
        title: string;
        status: PostStatus;
        moderation_status: PostModeration;
        author: RawAuthor | RawAuthor[] | null;
      }
    | Array<{
        id: string;
        slug: string;
        title: string;
        status: PostStatus;
        moderation_status: PostModeration;
        author: RawAuthor | RawAuthor[] | null;
      }>
    | null;
}

function first(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

export default async function AdminContentPage({
  params,
  searchParams,
}: {
  params: Promise<{locale: string}>;
  searchParams: Promise<{done?: string | string[]; error?: string | string[]}>;
}) {
  const {locale} = await params;
  if (!hasLocale(routing.locales, locale)) return null;
  const query = await searchParams;
  const context = await requireStaff(locale, '/admin/content');
  const isAdmin = context.role === 'admin';

  const [t, tCommon, tArticles, tExperiments, tStatuses, tCategories, supabase] =
    await Promise.all([
      getTranslations({locale, namespace: 'Admin.content'}),
      getTranslations({locale, namespace: 'Common'}),
      getTranslations({locale, namespace: 'Articles.detail'}),
      getTranslations({locale, namespace: 'Experiments.detail'}),
      getTranslations({locale, namespace: 'Statuses'}),
      getTranslations({locale, namespace: 'Categories'}),
      createClient(),
    ]);

  const [pendingResult, contentResult] = await Promise.all([
    supabase
      .from('experiments')
      .select(
        `post_id, summary, category,
         post:posts!experiments_post_id_fkey(id, slug, title, status, moderation_status, author:profiles!posts_author_id_fkey(display_name, username))`,
      )
      .eq('sensitive', true)
      .is('sensitive_approved_at', null)
      .order('created_at', {ascending: false}),
    supabase
      .from('posts')
      .select(
        `id, slug, kind, title, status, moderation_status, is_featured, is_demo, updated_at, created_at,
         author:profiles!posts_author_id_fkey(display_name, username),
         experiment:experiments(sensitive, sensitive_approved_at)`,
      )
      .order('updated_at', {ascending: false})
      .limit(60),
  ]);

  const pending = ((pendingResult.data ?? []) as RawPendingSensitive[])
    .map((row) => ({...row, post: normalizeRelated(row.post)}))
    .filter((row) => Boolean(row.post));

  const content = ((contentResult.data ?? []) as RawContentPost[]).map((row) => ({
    ...row,
    author: normalizeRelated(row.author),
    experiment: normalizeRelated(row.experiment),
  }));

  const done = first(query.done);
  const flashKey: Record<string, string> = {
    featured: 'flashFeatured',
    unfeatured: 'flashUnfeatured',
    hidden: 'flashHidden',
    restored: 'flashRestored',
    removed: 'flashRemoved',
    sensitiveApproved: 'flashSensitiveApproved',
    sensitiveRevoked: 'flashSensitiveRevoked',
  };
  const flashMessage = done ? flashKey[done] : undefined;
  const error = first(query.error);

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
        {error ? (
          <Alert variant="danger" className="mt-6">
            {t('flashFailed')}
          </Alert>
        ) : null}

        <section className="mt-8 rounded-lg border border-border bg-card p-5 sm:p-6">
          <h2 className="font-serif text-2xl font-semibold tracking-tight text-foreground">
            {t('pendingSensitiveTitle')}
          </h2>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">
            {t('pendingSensitiveDescription')}
          </p>

          {pending.length === 0 ? (
            <p className="mt-5 text-sm text-muted-foreground">
              {t('pendingSensitiveEmpty')}
            </p>
          ) : (
            <div className="mt-5 space-y-4">
              {pending.map((row) => {
                const post = row.post;
                if (!post) return null;
                const author = normalizeRelated(post.author);
                return (
                  <article
                    key={row.post_id}
                    className="rounded-md border border-[#e9d6ad] bg-[#fbf7ec] p-4"
                  >
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0">
                        <p className="eyebrow">
                          {tCategories(`${row.category}.name`)}
                        </p>
                        <Link
                          href={{
                            pathname: '/experiments/[slug]',
                            params: {slug: post.slug},
                          }}
                          className="mt-1.5 block font-serif text-xl font-semibold leading-tight tracking-tight text-foreground underline-offset-4 hover:underline"
                        >
                          {post.title}
                        </Link>
                        <p className="mt-1 text-xs text-muted-foreground">
                          {author?.display_name ?? ''}
                          {author ? ` · @${author.username}` : ''}
                        </p>
                        <p className="mt-2 line-clamp-2 text-sm leading-6 text-muted-foreground">
                          {row.summary}
                        </p>
                      </div>
                      <form
                        action={approveSensitiveAction.bind(null, locale, row.post_id, true)}
                        className="shrink-0"
                      >
                        <Button type="submit" size="sm">
                          <ShieldCheck aria-hidden="true" />
                          {t('approveSensitive')}
                        </Button>
                      </form>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        <section className="mt-8">
          <h2 className="font-serif text-2xl font-semibold tracking-tight text-foreground">
            {t('listTitle')}
          </h2>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">
            {t('listDescription')}
          </p>

          {content.length === 0 ? (
            <p className="mt-5 text-sm text-muted-foreground">{t('empty')}</p>
          ) : (
            <ul className="mt-4 divide-y divide-border overflow-hidden rounded-lg border border-border bg-card">
              {content.map((post) => {
                const author = post.author;
                const experiment = post.experiment;
                const sensitivePending = Boolean(
                  experiment?.sensitive && !experiment.sensitive_approved_at,
                );
                const sensitiveApproved = Boolean(
                  experiment?.sensitive && experiment.sensitive_approved_at,
                );
                const href =
                  post.kind === 'experiment'
                    ? ({
                        pathname: '/experiments/[slug]',
                        params: {slug: post.slug},
                      } as const)
                    : ({
                        pathname: '/articles/[slug]',
                        params: {slug: post.slug},
                      } as const);
                return (
                  <li key={post.id} className="p-4 sm:p-5">
                    <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="eyebrow">
                            {post.kind === 'experiment'
                              ? tExperiments('eyebrow')
                              : tArticles('eyebrow')}
                          </span>
                          {post.is_demo ? (
                            <Badge variant="demo" title={tCommon('demoTooltip')}>
                              {tCommon('demo')}
                            </Badge>
                          ) : null}
                          {sensitivePending ? (
                            <Badge variant="warning">{t('sensitivePending')}</Badge>
                          ) : sensitiveApproved ? (
                            <Badge variant="success">{t('sensitiveApproved')}</Badge>
                          ) : null}
                          {post.is_featured ? (
                            <Badge variant="default">{t('columns.featured')}</Badge>
                          ) : null}
                        </div>
                        <Link
                          href={href}
                          className="mt-2 block font-serif text-xl font-semibold leading-tight tracking-tight text-foreground underline-offset-4 hover:underline"
                        >
                          {post.title}
                        </Link>
                        <p className="mt-1 text-xs text-muted-foreground">
                          {author?.display_name ?? ''}
                          {author ? ` · @${author.username}` : ''}
                        </p>
                        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 text-xs text-muted-foreground">
                          <span className="inline-flex items-center gap-1.5">
                            {t('columns.status')}:
                            <Badge variant="neutral">{tStatuses(post.status)}</Badge>
                          </span>
                          <span className="inline-flex items-center gap-1.5">
                            {t('columns.moderation')}:
                            <Badge
                              variant={
                                post.moderation_status === 'visible'
                                  ? 'outline'
                                  : 'warning'
                              }
                            >
                              {tStatuses(post.moderation_status)}
                            </Badge>
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-start gap-2 lg:max-w-[19rem] lg:justify-end">
                        <Link
                          href={href}
                          className={buttonVariants({variant: 'outline', size: 'sm'})}
                        >
                          <Eye aria-hidden="true" />
                          {t('view')}
                        </Link>

                        {isAdmin ? (
                          <form
                            action={featurePostAction.bind(
                              null,
                              locale,
                              post.id,
                              !post.is_featured,
                            )}
                          >
                            <Button
                              type="submit"
                              variant="outline"
                              size="sm"
                              disabled={post.status !== 'published' && !post.is_featured}
                            >
                              <Star aria-hidden="true" />
                              {post.is_featured ? t('unfeature') : t('feature')}
                            </Button>
                          </form>
                        ) : null}

                        {post.moderation_status === 'visible' ? (
                          <form
                            action={moderatePostAction.bind(
                              null,
                              locale,
                              post.id,
                              'hidden',
                            )}
                          >
                            <Button type="submit" variant="secondary" size="sm">
                              <EyeOff aria-hidden="true" />
                              {t('hide')}
                            </Button>
                          </form>
                        ) : (
                          <form
                            action={moderatePostAction.bind(
                              null,
                              locale,
                              post.id,
                              'visible',
                            )}
                          >
                            <Button type="submit" variant="secondary" size="sm">
                              <RotateCcw aria-hidden="true" />
                              {t('restore')}
                            </Button>
                          </form>
                        )}

                        {post.moderation_status !== 'removed' ? (
                          <form
                            action={moderatePostAction.bind(
                              null,
                              locale,
                              post.id,
                              'removed',
                            )}
                          >
                            <Button type="submit" variant="dangerOutline" size="sm">
                              <Trash2 aria-hidden="true" />
                              {t('remove')}
                            </Button>
                          </form>
                        ) : null}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
