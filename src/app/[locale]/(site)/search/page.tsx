import type {Metadata} from 'next';
import {ArrowRight, Search as SearchIcon} from 'lucide-react';
import {hasLocale} from 'next-intl';
import {getTranslations} from 'next-intl/server';
import {Link, getPathname} from '@/i18n/navigation';
import {routing} from '@/i18n/routing';
import {formatDate} from '@/lib/format';
import {createClient} from '@/lib/supabase/server';
import type {ContentLanguage, PostKind} from '@/lib/types';
import {Avatar} from '@/components/ui/avatar';
import {Badge} from '@/components/ui/badge';
import {EmptyState} from '@/components/empty-state';
import {cn} from '@/lib/cn';

interface SearchPostRow {
  id: string;
  kind: PostKind;
  slug: string;
  title: string;
  excerpt: string | null;
  language: ContentLanguage;
  category: string | null;
  author_username: string;
  author_display_name: string;
  author_avatar_url: string | null;
  author_deleted: boolean;
  published_at: string | null;
  upvote_count: number;
  comment_count: number;
  is_demo: boolean;
  rank: number;
}

interface SearchPersonRow {
  id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
  bio: string | null;
  affiliation: string | null;
  is_demo: boolean;
}

function first(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{locale: string}>;
}): Promise<Metadata> {
  const {locale} = await params;
  const t = await getTranslations({locale, namespace: 'Search'});
  return {title: t('title'), description: t('description')};
}

export default async function SearchPage({
  params,
  searchParams,
}: {
  params: Promise<{locale: string}>;
  searchParams: Promise<{q?: string | string[]; kind?: string | string[]}>;
}) {
  const {locale} = await params;
  if (!hasLocale(routing.locales, locale)) return null;
  const query = await searchParams;
  const rawQuery = first(query.q)?.trim().slice(0, 200) ?? '';
  const kindParam = first(query.kind);
  const kind: 'article' | 'experiment' | null =
    kindParam === 'article' || kindParam === 'experiment' ? kindParam : null;
  const hasQuery = rawQuery.length >= 2;

  const [t, tCommon, tLanguages, tCategories, supabase] = await Promise.all([
    getTranslations({locale, namespace: 'Search'}),
    getTranslations({locale, namespace: 'Common'}),
    getTranslations({locale, namespace: 'LanguageNames'}),
    getTranslations({locale, namespace: 'Categories'}),
    createClient(),
  ]);

  const [postsResult, peopleResult] = hasQuery
    ? await Promise.all([
        supabase.rpc('search_posts', {
          p_query: rawQuery,
          p_kind: kind,
          p_limit: 30,
          p_offset: 0,
        }),
        supabase.rpc('search_people', {p_query: rawQuery, p_limit: 8}),
      ])
    : [
        {data: [], error: null},
        {data: [], error: null},
      ];

  if (postsResult.error) {
    console.error('Search posts failed:', postsResult.error.message);
  }
  if (peopleResult.error) {
    console.error('Search people failed:', peopleResult.error.message);
  }

  const posts = (postsResult.data ?? []) as SearchPostRow[];
  const people = (peopleResult.data ?? []) as SearchPersonRow[];
  const hasResults = posts.length > 0 || people.length > 0;
  const searchAction = getPathname({locale, href: '/search'});

  const buildHref = (kindValue?: 'article' | 'experiment') => {
    const searchQuery: Record<string, string> = {};
    if (rawQuery) searchQuery.q = rawQuery;
    if (kindValue) searchQuery.kind = kindValue;
    return {pathname: '/search' as const, query: searchQuery};
  };

  const kindFilters: Array<{
    value: 'all' | 'article' | 'experiment';
    label: string;
    href: ReturnType<typeof buildHref>;
    active: boolean;
  }> = [
    {
      value: 'all',
      label: t('filterAll'),
      href: buildHref(),
      active: kind === null,
    },
    {
      value: 'article',
      label: t('filterArticles'),
      href: buildHref('article'),
      active: kind === 'article',
    },
    {
      value: 'experiment',
      label: t('filterExperiments'),
      href: buildHref('experiment'),
      active: kind === 'experiment',
    },
  ];

  return (
    <div className="page-shell py-12 sm:py-16">
      <div className="mx-auto max-w-4xl">
        <p className="eyebrow">{t('eyebrow')}</p>
        <h1 className="mt-2 font-serif text-4xl font-semibold leading-[1.08] tracking-[-0.025em] text-foreground sm:text-5xl">
          {t('title')}
        </h1>
        <p className="mt-4 max-w-2xl text-pretty text-sm leading-7 text-muted-foreground sm:text-base">
          {t('description')}
        </p>

        <form
          action={searchAction}
          method="get"
          role="search"
          className="mt-7 flex flex-col gap-2 sm:flex-row"
        >
          <label htmlFor="search-page-input" className="sr-only">
            {tCommon('search')}
          </label>
          <input
            id="search-page-input"
            name="q"
            type="search"
            defaultValue={rawQuery}
            placeholder={t('placeholder')}
            className="h-11 w-full rounded-md border border-input bg-card px-3.5 text-sm text-foreground placeholder:text-muted-foreground/70 focus-visible:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/25"
          />
          {kind ? <input type="hidden" name="kind" value={kind} /> : null}
          <button
            type="submit"
            className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-md bg-primary px-5 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary-hover"
          >
            <SearchIcon aria-hidden="true" className="h-4 w-4" />
            {t('submit')}
          </button>
        </form>

        {!hasQuery ? (
          <EmptyState
            className="mt-10"
            title={t('noQueryTitle')}
            description={t('noQueryDescription')}
          />
        ) : (
          <>
            <div className="mt-9 flex flex-col gap-4 border-b border-border pb-5 sm:flex-row sm:items-end sm:justify-between">
              <p className="text-sm text-muted-foreground">
                {t('resultsFor', {query: rawQuery})}
              </p>
              <nav aria-label={t('filterLabel')} className="flex flex-wrap gap-1.5">
                {kindFilters.map((filter) => (
                  <Link
                    key={filter.value}
                    href={filter.href}
                    aria-current={filter.active ? 'page' : undefined}
                    className={cn(
                      'rounded-md border px-3 py-1.5 text-xs font-medium transition-colors',
                      filter.active
                        ? 'border-foreground bg-foreground text-background'
                        : 'border-border bg-card text-muted-foreground hover:text-foreground',
                    )}
                  >
                    {filter.label}
                  </Link>
                ))}
              </nav>
            </div>

            {!hasResults ? (
              <EmptyState
                className="mt-10"
                title={t('noResultsTitle')}
                description={t('noResultsDescription')}
              />
            ) : (
              <div className="mt-8 space-y-10">
                {posts.length > 0 ? (
                  <section>
                    <h2 className="font-serif text-2xl font-semibold tracking-tight text-foreground">
                      {t('contentResults')}{' '}
                      <span className="text-base font-normal text-muted-foreground">
                        ({t('contentCount', {count: posts.length})})
                      </span>
                    </h2>
                    <div className="mt-4 divide-y divide-border overflow-hidden rounded-lg border border-border bg-card">
                      {posts.map((post) => {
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
                          <Link
                            key={post.id}
                            href={href}
                            className="group block p-4 transition-colors hover:bg-[#faf8f3] sm:p-5"
                          >
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="eyebrow">
                                {post.kind === 'experiment'
                                  ? post.category
                                    ? tCategories(`${post.category}.name`)
                                    : t('filterExperiments')
                                  : t('filterArticles')}
                              </span>
                              {post.is_demo ? (
                                <Badge variant="demo">{tCommon('demo')}</Badge>
                              ) : null}
                              {post.language !== locale ? (
                                <Badge variant="outline">
                                  {tLanguages(post.language)}
                                </Badge>
                              ) : null}
                            </div>
                            <h3 className="mt-2 font-serif text-xl font-semibold leading-tight tracking-tight text-foreground decoration-transparent underline-offset-4 group-hover:underline group-hover:decoration-border">
                              {post.title}
                            </h3>
                            {post.excerpt ? (
                              <p className="mt-1.5 line-clamp-2 text-sm leading-6 text-muted-foreground">
                                {post.excerpt}
                              </p>
                            ) : null}
                            <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                              {post.author_deleted
                                ? tCommon('deletedProfile')
                                : post.author_display_name}
                              {post.published_at ? (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <time dateTime={post.published_at}>
                                    {formatDate(post.published_at, locale)}
                                  </time>
                                </>
                              ) : null}
                              <span aria-hidden="true">·</span>
                              <span>{post.upvote_count} ↑</span>
                            </div>
                          </Link>
                        );
                      })}
                    </div>
                  </section>
                ) : null}

                {people.length > 0 ? (
                  <section>
                    <h2 className="font-serif text-2xl font-semibold tracking-tight text-foreground">
                      {t('peopleResults')}{' '}
                      <span className="text-base font-normal text-muted-foreground">
                        ({t('peopleCount', {count: people.length})})
                      </span>
                    </h2>
                    <div className="mt-4 grid gap-3 sm:grid-cols-2">
                      {people.map((person) => (
                        <Link
                          key={person.id}
                          href={{
                            pathname: '/people/[username]',
                            params: {username: person.username},
                          }}
                          className="group flex gap-3 rounded-lg border border-border bg-card p-4 transition-colors hover:border-[#c9c1b2]"
                        >
                          <Avatar
                            name={person.display_name}
                            src={person.avatar_url}
                            size="md"
                            alt=""
                          />
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-foreground">
                              {person.display_name}
                            </p>
                            <p className="truncate text-xs text-muted-foreground">
                              @{person.username}
                              {person.affiliation ? ` · ${person.affiliation}` : ''}
                            </p>
                            {person.bio ? (
                              <p className="mt-1.5 line-clamp-2 text-xs leading-5 text-muted-foreground">
                                {person.bio}
                              </p>
                            ) : null}
                          </div>
                          <ArrowRight
                            aria-hidden="true"
                            className="ml-auto mt-1 h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5"
                          />
                        </Link>
                      ))}
                    </div>
                  </section>
                ) : null}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
