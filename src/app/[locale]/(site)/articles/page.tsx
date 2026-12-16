import type {Metadata} from 'next';
import {FileText, Plus, X} from 'lucide-react';
import {hasLocale} from 'next-intl';
import {getTranslations} from 'next-intl/server';
import {Link, getPathname, redirect} from '@/i18n/navigation';
import {routing} from '@/i18n/routing';
import {PAGE_SIZE} from '@/lib/site';
import {mapPublicPostCards, type PublicPostCardRow} from '@/lib/post-cards';
import {createClient} from '@/lib/supabase/server';
import {ArticleCard} from '@/components/post-card';
import {AutoSubmitSelect} from '@/components/auto-submit-select';
import {Pagination} from '@/components/pagination';
import {EmptyState} from '@/components/empty-state';
import {Button, buttonVariants} from '@/components/ui/button';
import {Badge} from '@/components/ui/badge';

export async function generateMetadata({
  params,
}: {
  params: Promise<{locale: string}>;
}): Promise<Metadata> {
  const {locale} = await params;
  if (!hasLocale(routing.locales, locale)) return {};
  const t = await getTranslations({locale, namespace: 'Articles.listing'});
  return {
    title: t('title'),
    description: t('description'),
    alternates: {canonical: getPathname({locale, href: '/articles'})},
  };
}

function first(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

function buildHref(options: {tag?: string; sort?: string; page?: number}) {
  const query: Record<string, string> = {};
  if (options.tag) query.tag = options.tag;
  if (options.sort === 'popular') query.sort = 'popular';
  if (options.page && options.page > 1) query.page = String(options.page);
  return {pathname: '/articles' as const, query};
}

export default async function ArticlesPage({
  params,
  searchParams,
}: {
  params: Promise<{locale: string}>;
  searchParams: Promise<{
    tag?: string | string[];
    sort?: string | string[];
    page?: string | string[];
  }>;
}) {
  const {locale} = await params;
  if (!hasLocale(routing.locales, locale)) return null;
  const filters = await searchParams;

  const rawTag = first(filters.tag)?.trim().toLowerCase().slice(0, 80) || null;
  const tag = rawTag && /^[a-z0-9-]+$/.test(rawTag) ? rawTag : null;
  const sort = first(filters.sort) === 'popular' ? 'popular' : 'recent';
  const parsedPage = Number.parseInt(first(filters.page) ?? '1', 10);
  const page = Number.isFinite(parsedPage) && parsedPage > 0 ? parsedPage : 1;
  const from = (page - 1) * PAGE_SIZE;

  const [t, tCommon, supabase] = await Promise.all([
    getTranslations({locale, namespace: 'Articles.listing'}),
    getTranslations({locale, namespace: 'Common'}),
    createClient(),
  ]);

  const [{data, error}, tagResult] = await Promise.all([
    supabase.rpc('public_post_cards', {
      p_kind: 'article',
      p_tag: tag,
      p_sort: sort,
      p_limit: PAGE_SIZE,
      p_offset: from,
    }),
    tag
      ? supabase.from('tags').select('name').eq('slug', tag).maybeSingle()
      : Promise.resolve({data: null, error: null}),
  ]);

  if (error) console.error('Articles query failed:', error.message);

  const {cards, total} = mapPublicPostCards((data ?? []) as PublicPostCardRow[]);
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  if (page > 1 && cards.length === 0) {
    redirect({href: buildHref({tag: tag ?? undefined, sort, page: 1}), locale});
  }

  const tagLabel = tagResult.data?.name || tag;
  const baseQuery = {tag: tag ?? undefined, sort};
  const actionPath = getPathname({locale, href: '/articles'});

  return (
    <div className="page-shell py-12 sm:py-16">
      <div className="flex flex-col gap-5 border-b border-border pb-9 sm:flex-row sm:items-end sm:justify-between">
        <div className="max-w-2xl">
          <p className="eyebrow">{t('eyebrow')}</p>
          <h1 className="mt-2 font-serif text-4xl font-semibold leading-[1.08] tracking-[-0.025em] text-foreground sm:text-5xl">
            {t('title')}
          </h1>
          <p className="mt-4 max-w-xl text-pretty text-sm leading-7 text-muted-foreground sm:text-base">
            {t('description')}
          </p>
        </div>
        <Link
          href="/articles/new"
          className={buttonVariants({size: 'default'})}
        >
          <Plus aria-hidden="true" />
          {t('newArticle')}
        </Link>
      </div>

      <div className="mt-7 flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-1.5 text-sm text-muted-foreground">
              <FileText aria-hidden="true" className="h-4 w-4" />
              {t('count', {count: total})}
            </span>
            {tag ? (
              <Link
                href={buildHref({sort})}
                className="inline-flex items-center gap-1.5"
              >
                <Badge variant="outline" className="gap-1.5 py-1">
                  {t('tagFilter', {tag: tagLabel})}
                  <X aria-hidden="true" className="h-3 w-3" />
                </Badge>
                <span className="sr-only">{t('clearTag')}</span>
              </Link>
            ) : null}
          </div>

          <form
            action={actionPath}
            method="get"
            className="flex flex-wrap items-end gap-2"
          >
            {tag ? <input type="hidden" name="tag" value={tag} /> : null}
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-muted-foreground">
                {t('sortLabel')}
              </span>
              <AutoSubmitSelect
                name="sort"
                defaultValue={sort}
                className="h-9 rounded-md border border-input bg-card px-3 pr-8 text-sm text-foreground focus-visible:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/25"
              >
                <option value="recent">{t('sortRecent')}</option>
                <option value="popular">{t('sortPopular')}</option>
              </AutoSubmitSelect>
            </label>
            <Button type="submit" variant="outline" size="sm" className="h-9">
              {tCommon('applyFilters')}
            </Button>
          </form>
        </div>
      </div>

      {cards.length > 0 ? (
        <>
          <div className="mt-8 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {cards.map((post) => (
              <ArticleCard key={post.id} post={post} showCover />
            ))}
          </div>
          <Pagination
            page={page}
            totalPages={totalPages}
            previousHref={
              page > 1
                ? buildHref({...baseQuery, page: page - 1})
                : undefined
            }
            nextHref={
              page < totalPages
                ? buildHref({...baseQuery, page: page + 1})
                : undefined
            }
          />
        </>
      ) : (
        <EmptyState
          className="mt-8"
          title={t('emptyTitle')}
          description={t('emptyDescription')}
          action={
            tag || sort !== 'recent' ? (
              <Link
                href="/articles"
                className={buttonVariants({variant: 'outline', size: 'sm'})}
              >
                {t('resetFilters')}
              </Link>
            ) : undefined
          }
        />
      )}
    </div>
  );
}
