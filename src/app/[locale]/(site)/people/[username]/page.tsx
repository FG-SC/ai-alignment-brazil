import type {Metadata, ResolvingMetadata} from 'next';
import {
  Building2,
  CalendarDays,
  ExternalLink,
  MapPin,
  Pencil,
} from 'lucide-react';
import {hasLocale} from 'next-intl';
import {getTranslations} from 'next-intl/server';
import {notFound} from 'next/navigation';
import {cache} from 'react';
import {Link, getPathname} from '@/i18n/navigation';
import {routing} from '@/i18n/routing';
import {getSessionContext} from '@/lib/auth';
import {excerptFromMarkdown, formatDate} from '@/lib/format';
import {
  mapPublicPostCards,
  normalizeRelated,
  type PublicPostCardRow,
} from '@/lib/post-cards';
import {createClient} from '@/lib/supabase/server';
import type {AppRole, PostKind, PostModeration, PostStatus} from '@/lib/types';
import {Avatar} from '@/components/ui/avatar';
import {Badge} from '@/components/ui/badge';
import {Alert} from '@/components/ui/alert';
import {buttonVariants} from '@/components/ui/button';
import {EmptyState} from '@/components/empty-state';
import {ArticleCard, ExperimentCard} from '@/components/post-card';

interface ProfilePageRecord {
  id: string;
  user_id: string | null;
  username: string;
  display_name: string;
  avatar_url: string | null;
  bio: string | null;
  location: string | null;
  affiliation: string | null;
  research_interests: string[];
  github_url: string | null;
  website_url: string | null;
  linkedin_url: string | null;
  is_demo: boolean;
  created_at: string;
  deleted_at: string | null;
}

interface CommentContribution {
  id: string;
  body: string;
  created_at: string;
  post:
    | {kind: PostKind; slug: string; title: string}
    | Array<{kind: PostKind; slug: string; title: string}>
    | null;
}

interface PrivatePostRow {
  id: string;
  slug: string;
  kind: PostKind;
  title: string;
  status: PostStatus;
  moderation_status: PostModeration;
  experiment:
    | {sensitive?: boolean | null; sensitive_approved_at?: string | null}
    | Array<{sensitive?: boolean | null; sensitive_approved_at?: string | null}>
    | null;
}

const getProfileRecord = cache(
  async (username: string): Promise<ProfilePageRecord | null> => {
    const supabase = await createClient();
    const {data, error} = await supabase
      .from('profiles')
      .select(
        'id, user_id, username, display_name, avatar_url, bio, location, affiliation, research_interests, github_url, website_url, linkedin_url, is_demo, created_at, deleted_at',
      )
      .eq('username', username)
      .maybeSingle();

    if (error) {
      console.error('Profile query failed:', error.message);
      return null;
    }
    return (data as ProfilePageRecord | null) ?? null;
  },
);

export async function generateMetadata(
  {
    params,
  }: {
    params: Promise<{locale: string; username: string}>;
  },
  parent: ResolvingMetadata,
): Promise<Metadata> {
  const {locale: rawLocale, username} = await params;
  if (!hasLocale(routing.locales, rawLocale)) return {};
  const locale = rawLocale;
  const profile = await getProfileRecord(username);
  if (!profile) notFound();

  const [t, tCommon] = await Promise.all([
    getTranslations({locale, namespace: 'People'}),
    getTranslations({locale, namespace: 'Common'}),
  ]);
  const title = profile.deleted_at ? tCommon('deletedProfile') : profile.display_name;
  const description =
    profile.bio ||
    t('publicProfileOf', {name: profile.deleted_at ? title : profile.display_name});
  const path = getPathname({
    locale,
    href: {pathname: '/people/[username]', params: {username: profile.username}},
  });

  const parentMetadata = await parent;
  const previousOgImages = parentMetadata.openGraph?.images;
  const previousTwitterImages = parentMetadata.twitter?.images;

  return {
    title,
    description,
    alternates: {canonical: path},
    openGraph: {
      type: 'profile',
      title,
      description,
      url: path,
      username: profile.username,
      images: previousOgImages,
    },
    twitter: {
      card: 'summary',
      title,
      description,
      images: previousTwitterImages,
    },
    robots: profile.deleted_at
      ? {index: false, follow: false}
      : {index: true, follow: true},
  };
}

export default async function PersonPage({
  params,
}: {
  params: Promise<{locale: string; username: string}>;
}) {
  const {locale: rawLocale, username} = await params;
  if (!hasLocale(routing.locales, rawLocale)) return null;
  const locale = rawLocale;
  const profile = await getProfileRecord(username);
  if (!profile) notFound();

  const [session, t, tCommon, tStatuses, tRoles, tArticles, tExperiments, supabase] =
    await Promise.all([
      getSessionContext(),
      getTranslations({locale, namespace: 'People'}),
      getTranslations({locale, namespace: 'Common'}),
      getTranslations({locale, namespace: 'Statuses'}),
      getTranslations({locale, namespace: 'Roles'}),
      getTranslations({locale, namespace: 'Articles.detail'}),
      getTranslations({locale, namespace: 'Experiments.detail'}),
      createClient(),
    ]);

  const isSelf = Boolean(session.profile && session.profile.id === profile.id);
  const authorDeleted = Boolean(profile.deleted_at);
  const displayName = authorDeleted ? tCommon('deletedProfile') : profile.display_name;

  const [statsResult, cardsResult, roleResult, commentsResult, privateResult] =
    await Promise.all([
      supabase.rpc('public_researcher_stats', {p_username: profile.username}),
      supabase.rpc('public_post_cards', {
        p_author_username: profile.username,
        p_limit: 50,
        p_offset: 0,
      }),
      supabase
        .from('user_roles')
        .select('role')
        .eq('profile_id', profile.id)
        .maybeSingle(),
      supabase
        .from('comments')
        .select('id, body, created_at, post:posts!comments_post_id_fkey(kind, slug, title)')
        .eq('author_id', profile.id)
        .eq('status', 'visible')
        .is('deleted_at', null)
        .order('created_at', {ascending: false})
        .limit(5),
      isSelf
        ? supabase
            .from('posts')
            .select(
              'id, slug, kind, title, status, moderation_status, experiment:experiments(sensitive, sensitive_approved_at)',
            )
            .eq('author_id', profile.id)
            .order('updated_at', {ascending: false})
        : Promise.resolve({data: [], error: null}),
    ]);

  const stats = (statsResult.data ?? {}) as {
    articles?: number;
    experiments?: number;
    comments?: number;
    upvotes?: number;
  };
  const {cards: publicCards} = mapPublicPostCards(
    (cardsResult.data ?? []) as PublicPostCardRow[],
  );
  const publicArticles = publicCards.filter((card) => card.kind === 'article');
  const publicExperiments = publicCards.filter((card) => card.kind === 'experiment');
  const role = (roleResult.data?.role as AppRole | undefined) ?? 'member';

  const comments = ((commentsResult.data ?? []) as CommentContribution[])
    .map((comment) => ({
      ...comment,
      post: normalizeRelated(comment.post),
    }))
    .filter((comment) => Boolean(comment.post));

  const privateItems = ((privateResult.data ?? []) as PrivatePostRow[])
    .map((item) => {
      const experiment = normalizeRelated(item.experiment);
      const pendingSensitive = Boolean(
        item.kind === 'experiment' &&
          experiment?.sensitive &&
          !experiment.sensitive_approved_at,
      );
      const publiclyVisible =
        item.status === 'published' &&
        item.moderation_status === 'visible' &&
        !pendingSensitive;
      let label = t('privateBadge');
      if (item.moderation_status !== 'visible') {
        label = tStatuses(item.moderation_status);
      } else if (item.status !== 'published') {
        label = tStatuses(item.status);
      } else if (pendingSensitive) {
        label = t('pendingReview');
      }
      return {...item, pendingSensitive, publiclyVisible, label};
    })
    .filter((item) => !item.publiclyVisible);

  const statItems = [
    {label: t('stats.articles'), value: Number(stats.articles ?? 0)},
    {label: t('stats.experiments'), value: Number(stats.experiments ?? 0)},
    {label: t('stats.comments'), value: Number(stats.comments ?? 0)},
    {label: t('stats.upvotes'), value: Number(stats.upvotes ?? 0)},
  ];

  const links = [
    {href: profile.github_url, label: t('github')},
    {href: profile.website_url, label: t('website')},
    {href: profile.linkedin_url, label: t('linkedin')},
  ].filter((link) => Boolean(link.href));

  const hasPublicContent = publicCards.length > 0;

  return (
    <div className="page-shell py-10 sm:py-14">
      <div className="mx-auto max-w-5xl">
        <header className="flex flex-col gap-6 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex min-w-0 flex-col gap-5 sm:flex-row">
            <Avatar
              name={displayName}
              src={profile.avatar_url}
              size="xl"
              alt=""
            />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                {role !== 'member' ? (
                  <Badge variant="outline">{tRoles(role)}</Badge>
                ) : null}
                {profile.is_demo ? (
                  <Badge variant="demo" title={tCommon('demoTooltip')}>
                    {tCommon('demo')}
                  </Badge>
                ) : null}
              </div>
              <h1 className="mt-3 font-serif text-4xl font-semibold leading-[1.08] tracking-[-0.03em] text-foreground sm:text-[3rem]">
                {displayName}
              </h1>
              <p className="mt-1.5 text-sm font-medium text-muted-foreground">
                @{profile.username}
              </p>
              {profile.bio ? (
                <p className="mt-4 max-w-2xl text-pretty text-sm leading-7 text-[#424a5c] sm:text-[0.9375rem]">
                  {profile.bio}
                </p>
              ) : null}

              <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-muted-foreground">
                {profile.affiliation ? (
                  <span className="inline-flex items-center gap-1.5">
                    <Building2 aria-hidden="true" className="h-3.5 w-3.5" />
                    {profile.affiliation}
                  </span>
                ) : null}
                {profile.location ? (
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin aria-hidden="true" className="h-3.5 w-3.5" />
                    {profile.location}
                  </span>
                ) : null}
                <span className="inline-flex items-center gap-1.5">
                  <CalendarDays aria-hidden="true" className="h-3.5 w-3.5" />
                  {t('memberSince', {
                    date: formatDate(profile.created_at, locale),
                  })}
                </span>
              </div>

              {links.length > 0 ? (
                <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2">
                  {links.map((link) => (
                    <a
                      key={link.label}
                      href={link.href ?? '#'}
                      target="_blank"
                      rel="noopener noreferrer nofollow"
                      className="inline-flex items-center gap-1.5 text-sm font-medium text-primary underline-offset-4 hover:underline"
                    >
                      {link.label}
                      <ExternalLink aria-hidden="true" className="h-3.5 w-3.5" />
                    </a>
                  ))}
                </div>
              ) : null}

              {profile.research_interests.length > 0 ? (
                <div className="mt-5">
                  <p className="eyebrow">{t('researchInterests')}</p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {profile.research_interests.map((interest) => (
                      <span
                        key={interest}
                        className="rounded-sm border border-border bg-card px-2 py-0.5 text-xs leading-5 text-muted-foreground"
                      >
                        {interest}
                      </span>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
          </div>

          {isSelf ? (
            <Link
              href="/settings/profile"
              className={buttonVariants({variant: 'outline', size: 'sm', className: 'shrink-0'})}
            >
              <Pencil aria-hidden="true" />
              {t('editProfile')}
            </Link>
          ) : null}
        </header>

        {authorDeleted ? (
          <Alert variant="info" className="mt-7">
            {t('deletedAccount')}
          </Alert>
        ) : null}

        <div className="mt-8 grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-border bg-border sm:grid-cols-4">
          {statItems.map((item) => (
            <div key={item.label} className="bg-card px-4 py-4 sm:px-5">
              <p className="font-serif text-[1.75rem] font-semibold leading-none text-foreground">
                {item.value}
              </p>
              <p className="mt-2 text-xs leading-5 text-muted-foreground">
                {item.label}
              </p>
            </div>
          ))}
        </div>

        <div className="mt-12 space-y-12">
          {!hasPublicContent ? (
            <EmptyState title={t('noContent')} />
          ) : (
            <>
              {publicArticles.length > 0 ? (
                <section>
                  <h2 className="font-serif text-2xl font-semibold tracking-tight text-foreground">
                    {t('sections.articles')}
                  </h2>
                  <div className="mt-4 grid gap-5 md:grid-cols-2">
                    {publicArticles.map((article) => (
                      <ArticleCard key={article.id} post={article} />
                    ))}
                  </div>
                </section>
              ) : null}

              {publicExperiments.length > 0 ? (
                <section>
                  <h2 className="font-serif text-2xl font-semibold tracking-tight text-foreground">
                    {t('sections.experiments')}
                  </h2>
                  <div className="mt-4 grid gap-5 md:grid-cols-2">
                    {publicExperiments.map((experiment) => (
                      <ExperimentCard key={experiment.id} post={experiment} />
                    ))}
                  </div>
                </section>
              ) : null}
            </>
          )}

          {isSelf ? (
            <section>
              <h2 className="font-serif text-2xl font-semibold tracking-tight text-foreground">
                {t('sections.drafts')}
              </h2>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">
                {t('draftsDescription')}
              </p>
              {privateItems.length === 0 ? (
                <p className="mt-4 text-sm text-muted-foreground">{t('noDrafts')}</p>
              ) : (
                <ul className="mt-4 divide-y divide-border overflow-hidden rounded-lg border border-border bg-card">
                  {privateItems.map((item) => (
                    <li key={item.id}>
                      <Link
                        href={
                          item.kind === 'article'
                            ? {pathname: '/articles/[slug]', params: {slug: item.slug}}
                            : {
                                pathname: '/experiments/[slug]',
                                params: {slug: item.slug},
                              }
                        }
                        className="flex flex-col gap-2 px-4 py-3.5 transition-colors hover:bg-muted/60 sm:flex-row sm:items-center sm:justify-between sm:gap-4"
                      >
                        <span className="min-w-0">
                          <span className="block text-xs font-medium uppercase tracking-wider text-muted-foreground">
                            {item.kind === 'article'
                              ? tArticles('eyebrow')
                              : tExperiments('eyebrow')}
                          </span>
                          <span className="mt-1 block text-sm font-medium text-foreground">
                            {item.title}
                          </span>
                        </span>
                        <Badge variant="outline" className="self-start sm:self-auto">
                          {item.label}
                        </Badge>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          ) : null}

          {comments.length > 0 ? (
            <section>
              <h2 className="font-serif text-2xl font-semibold tracking-tight text-foreground">
                {t('sections.contributions')}
              </h2>
              <ul className="mt-4 divide-y divide-border overflow-hidden rounded-lg border border-border bg-card">
                {comments.map((comment) => {
                  const post = comment.post;
                  if (!post) return null;
                  const href =
                    post.kind === 'article'
                      ? ({
                          pathname: '/articles/[slug]',
                          params: {slug: post.slug},
                        } as const)
                      : ({
                          pathname: '/experiments/[slug]',
                          params: {slug: post.slug},
                        } as const);
                  return (
                    <li key={comment.id}>
                      <Link
                        href={href}
                        className="block px-4 py-3.5 transition-colors hover:bg-muted/60"
                      >
                        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                          <p className="text-sm font-medium text-foreground">
                            {post.title}
                          </p>
                          <time
                            dateTime={comment.created_at}
                            className="text-xs text-muted-foreground"
                          >
                            {formatDate(comment.created_at, locale)}
                          </time>
                        </div>
                        <p className="mt-1.5 line-clamp-2 text-sm leading-6 text-muted-foreground">
                          {excerptFromMarkdown(comment.body, 180)}
                        </p>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </section>
          ) : null}
        </div>
      </div>
    </div>
  );
}
