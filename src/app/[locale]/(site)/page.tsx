import {ArrowRight, ArrowUpRight} from 'lucide-react';
import {hasLocale} from 'next-intl';
import {getTranslations} from 'next-intl/server';
import {Link} from '@/i18n/navigation';
import {routing} from '@/i18n/routing';
import {mapPublicPostCards, type PublicPostCardRow} from '@/lib/post-cards';
import {RESEARCH_CATEGORIES, type ResearchCategory} from '@/lib/types';
import {createClient} from '@/lib/supabase/server';
import {formatNumber} from '@/lib/format';
import {cn} from '@/lib/cn';
import {badgeVariants} from '@/components/ui/badge';
import {buttonVariants} from '@/components/ui/button';
import {SectionHeading} from '@/components/section-heading';
import {EmptyState} from '@/components/empty-state';
import {ArticleCard, ExperimentCard} from '@/components/post-card';
import {Avatar} from '@/components/ui/avatar';

type FeedTab = 'latest' | 'discussed' | 'editors';

function parseFeedTab(value: string | string[] | undefined): FeedTab {
  const tab = Array.isArray(value) ? value[0] : value;
  return tab === 'discussed' || tab === 'editors' ? tab : 'latest';
}

export default async function HomePage({
  params,
  searchParams,
}: {
  params: Promise<{locale: string}>;
  searchParams: Promise<{tab?: string | string[]}>;
}) {
  const {locale: rawLocale} = await params;
  if (!hasLocale(routing.locales, rawLocale)) return null;
  const locale = rawLocale;
  const {tab: rawTab} = await searchParams;
  const activeTab = parseFeedTab(rawTab);

  const [tHome, tCategories] = await Promise.all([
    getTranslations({locale, namespace: 'Home'}),
    getTranslations({locale, namespace: 'Categories'}),
  ]);

  const supabase = await createClient();

  const [statsResult, featuredResult, feedResult, areaResult, membersResult] =
    await Promise.all([
      supabase.rpc('public_site_stats'),
      supabase.rpc('public_post_cards', {
        p_kind: 'experiment',
        p_featured: true,
        p_sort: 'recent',
        p_limit: 3,
        p_offset: 0,
      }),
      supabase.rpc('public_post_cards', {
        p_featured: activeTab === 'editors' ? true : null,
        p_sort: activeTab === 'discussed' ? 'discussed' : 'recent',
        p_limit: 6,
        p_offset: 0,
      }),
      supabase.rpc('public_category_counts'),
      supabase.rpc('public_community_members', {p_limit: 4}),
    ]);

  for (const [name, result] of [
    ['stats', statsResult],
    ['featured', featuredResult],
    ['feed', feedResult],
    ['categories', areaResult],
    ['members', membersResult],
  ] as const) {
    if (result.error) {
      console.error(`Home query failed (${name}):`, result.error.message);
    }
  }

  const stats = (statsResult.data ?? {articles: 0, experiments: 0, people: 0}) as {
    articles?: number;
    experiments?: number;
    people?: number;
  };
  const featured = mapPublicPostCards(
    (featuredResult.data ?? []) as PublicPostCardRow[],
  ).cards;
  const feed = mapPublicPostCards((feedResult.data ?? []) as PublicPostCardRow[]).cards;
  const memberRows = (membersResult.data ?? []) as Array<{
    id: string;
    username: string;
    display_name: string;
    avatar_url: string | null;
    bio: string | null;
    affiliation: string | null;
    research_interests: string[];
    contributions: number | string;
  }>;

  const countByCategory = new Map<string, number>();
  for (const row of (areaResult.data ?? []) as Array<{
    category: ResearchCategory;
    total: number | string;
  }>) {
    countByCategory.set(row.category, Number(row.total));
  }
  const areas = RESEARCH_CATEGORIES.map((category, index) => ({
    category,
    count: countByCategory.get(category) ?? 0,
    index,
  }))
    .sort((a, b) => b.count - a.count || a.index - b.index)
    .slice(0, 6);

  const tabs: Array<{id: FeedTab; label: string}> = [
    {id: 'latest', label: tHome('feed.tabs.latest')},
    {id: 'discussed', label: tHome('feed.tabs.discussed')},
    {id: 'editors', label: tHome('feed.tabs.editors')},
  ];

  const diagramSteps = [
    {label: tHome('hero.diagram.question'), number: '01'},
    {label: tHome('hero.diagram.hypothesis'), number: '02'},
    {label: tHome('hero.diagram.method'), number: '03'},
    {label: tHome('hero.diagram.result'), number: '04'},
    {label: tHome('hero.diagram.replication'), number: '05'},
  ];

  return (
    <>
      <section className="relative overflow-hidden border-b border-border">
        <div className="page-shell py-16 sm:py-20 lg:py-24">
          <div className="hero-grid">
            <div>
              <div className="flex items-center gap-2.5">
                <span aria-hidden="true" className="h-px w-7 bg-primary" />
                <p className="eyebrow text-[#3c4764]">{tHome('hero.eyebrow')}</p>
              </div>
              <h1 className="display-balance mt-6 max-w-2xl font-serif text-[2.65rem] font-semibold leading-[1.03] tracking-[-0.035em] text-foreground sm:text-6xl lg:text-[4.35rem]">
                {tHome('hero.title')}
              </h1>
              <p className="mt-6 max-w-xl text-pretty text-base leading-7 text-muted-foreground sm:text-[1.0625rem] sm:leading-8">
                {tHome('hero.description')}
              </p>

              <div className="mt-8 flex flex-col gap-2.5 sm:flex-row">
                <Link
                  href="/experiments"
                  className={buttonVariants({size: 'lg'})}
                >
                  {tHome('hero.primaryCta')}
                  <ArrowRight aria-hidden="true" />
                </Link>
                <Link
                  href="/experiments/new"
                  className={buttonVariants({variant: 'outline', size: 'lg'})}
                >
                  {tHome('hero.secondaryCta')}
                </Link>
              </div>

              <div className="mt-11 grid max-w-md grid-cols-3 border-y border-border">
                {[
                  {label: tHome('hero.stats.articles'), value: stats.articles ?? 0},
                  {
                    label: tHome('hero.stats.experiments'),
                    value: stats.experiments ?? 0,
                  },
                  {label: tHome('hero.stats.people'), value: stats.people ?? 0},
                ].map((item, index) => (
                  <div
                    key={item.label}
                    className={cn(
                      'py-4',
                      index > 0 && 'border-l border-border pl-5',
                    )}
                  >
                    <p className="font-serif text-2xl font-semibold leading-none text-foreground">
                      {formatNumber(item.value, locale)}
                    </p>
                    <p className="mt-1.5 text-xs text-muted-foreground">
                      {item.label}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            <aside className="relative">
              <div
                aria-hidden="true"
                className="dot-grid pointer-events-none absolute -inset-3 rounded-xl opacity-60"
              />
              <div className="relative rounded-lg border border-border bg-card p-6 shadow-subtle sm:p-8">
                <div className="flex items-center justify-between gap-4">
                  <div className="flex items-center gap-2">
                    <span
                      aria-hidden="true"
                      className="h-1.5 w-1.5 rounded-full bg-primary"
                    />
                    <p className="eyebrow">{tHome('hero.diagram.eyebrow')}</p>
                  </div>
                  <span className="font-mono text-[0.65rem] tracking-wider text-muted-foreground">
                    01 — 05
                  </span>
                </div>

                <ol className="relative mt-6 before:absolute before:bottom-7 before:left-[15px] before:top-7 before:w-px before:bg-border">
                  {diagramSteps.map((step, index) => {
                    const last = index === diagramSteps.length - 1;
                    return (
                      <li
                        key={step.number}
                        className="relative flex items-center gap-4 py-3.5"
                      >
                        <span
                          className={cn(
                            'relative z-10 inline-flex h-[31px] w-[31px] shrink-0 items-center justify-center rounded-full border font-mono text-[0.6rem]',
                            last
                              ? 'border-primary bg-primary text-primary-foreground'
                              : 'border-border bg-card text-muted-foreground',
                          )}
                        >
                          {step.number}
                        </span>
                        <span
                          className={cn(
                            'font-serif text-[1.15rem] font-semibold leading-none tracking-tight',
                            last ? 'text-primary' : 'text-foreground',
                          )}
                        >
                          {step.label}
                        </span>
                      </li>
                    );
                  })}
                </ol>

                <p className="mt-6 border-t border-border pt-5 text-sm leading-6 text-muted-foreground">
                  {tHome('hero.diagram.caption')}
                </p>
              </div>
            </aside>
          </div>
        </div>
      </section>

      <section className="page-shell py-16 sm:py-20">
        <SectionHeading
          eyebrow={tHome('featured.eyebrow')}
          title={tHome('featured.title')}
          description={tHome('featured.description')}
          action={
            <Link
              href="/experiments"
              className="inline-flex items-center gap-1.5 text-sm font-medium text-primary underline-offset-4 hover:underline"
            >
              {tHome('featured.cta')}
              <ArrowRight aria-hidden="true" className="h-4 w-4" />
            </Link>
          }
        />
        {featured.length > 0 ? (
          <div className="mt-8 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {featured.map((post) => (
              <ExperimentCard key={post.id} post={post} />
            ))}
          </div>
        ) : (
          <EmptyState
            className="mt-8"
            title={tHome('featured.title')}
            description={tHome('featured.empty')}
            action={
              <Link
                href="/experiments"
                className={buttonVariants({variant: 'outline', size: 'sm'})}
              >
                {tHome('featured.cta')}
              </Link>
            }
          />
        )}
      </section>

      <section className="border-y border-border bg-[#f7f5f0]">
        <div className="page-shell py-16 sm:py-20">
          <SectionHeading
            eyebrow={tHome('feed.eyebrow')}
            title={tHome('feed.title')}
            description={tHome('feed.description')}
          />

          <nav
            aria-label={tHome('feed.title')}
            className="mt-8 flex flex-wrap gap-x-6 gap-y-1 border-b border-border"
          >
            {tabs.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <Link
                  key={tab.id}
                  href={{pathname: '/', query: {tab: tab.id}}}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    '-mb-px border-b-2 pb-3 text-sm font-medium transition-colors',
                    active
                      ? 'border-primary text-foreground'
                      : 'border-transparent text-muted-foreground hover:text-foreground',
                  )}
                >
                  {tab.label}
                </Link>
              );
            })}
          </nav>

          {feed.length > 0 ? (
            <div className="mt-8 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
              {feed.map((post) =>
                post.kind === 'experiment' ? (
                  <ExperimentCard key={post.id} post={post} />
                ) : (
                  <ArticleCard key={post.id} post={post} />
                ),
              )}
            </div>
          ) : (
            <EmptyState
              className="mt-8"
              title={tHome('feed.title')}
              description={tHome('feed.empty')}
            />
          )}

          <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-2">
            <Link
              href="/experiments"
              className="inline-flex items-center gap-1.5 text-sm font-medium text-primary underline-offset-4 hover:underline"
            >
              {tHome('featured.cta')}
              <ArrowRight aria-hidden="true" className="h-4 w-4" />
            </Link>
            <Link
              href="/articles"
              className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
            >
              {tHome('feed.viewAllArticles')}
              <ArrowRight aria-hidden="true" className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </section>

      <section className="page-shell py-16 sm:py-20">
        <SectionHeading
          eyebrow={tHome('areas.eyebrow')}
          title={tHome('areas.title')}
          description={tHome('areas.description')}
          action={
            <Link
              href="/experiments"
              className="inline-flex items-center gap-1.5 text-sm font-medium text-primary underline-offset-4 hover:underline"
            >
              {tHome('featured.cta')}
              <ArrowRight aria-hidden="true" className="h-4 w-4" />
            </Link>
          }
        />

        <div className="mt-8 grid gap-px overflow-hidden rounded-lg border border-border bg-border sm:grid-cols-2 lg:grid-cols-3">
          {areas.map(({category, count}, index) => (
            <Link
              key={category}
              href={{pathname: '/experiments', query: {category}}}
              aria-label={tHome('areas.linkAria', {
                category: tCategories(`${category}.name`),
              })}
              className="group flex flex-col bg-card p-5 transition-colors hover:bg-[#faf8f3] sm:p-6"
            >
              <div className="flex items-center justify-between gap-3">
                <span className="font-mono text-[0.65rem] tracking-wider text-muted-foreground">
                  {String(index + 1).padStart(2, '0')}
                </span>
                <ArrowUpRight
                  aria-hidden="true"
                  className="h-4 w-4 text-muted-foreground transition-colors group-hover:text-primary"
                />
              </div>
              <h3 className="mt-5 font-serif text-[1.35rem] font-semibold leading-[1.15] tracking-[-0.015em] text-foreground">
                {tCategories(`${category}.name`)}
              </h3>
              <p className="mt-2 line-clamp-2 text-sm leading-6 text-muted-foreground">
                {tCategories(`${category}.description`)}
              </p>
              <p className="mt-5 text-xs font-medium text-[#4b5263]">
                {tHome('areas.experimentCount', {count})}
              </p>
            </Link>
          ))}
        </div>
      </section>

      <section className="border-y border-border bg-[#f7f5f0]">
        <div className="page-shell py-16 sm:py-20">
          <SectionHeading
            eyebrow={tHome('people.eyebrow')}
            title={tHome('people.title')}
            description={tHome('people.description')}
          />
          {memberRows.length > 0 ? (
            <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {memberRows.map((member) => (
                <Link
                  key={member.id}
                  href={{
                    pathname: '/people/[username]',
                    params: {username: member.username},
                  }}
                  className="group flex h-full flex-col rounded-lg border border-border bg-card p-5 transition-colors hover:border-[#c9c1b2] sm:p-6"
                >
                  <div className="flex items-start justify-between gap-3">
                    <Avatar
                      name={member.display_name}
                      src={member.avatar_url}
                      size="lg"
                      alt=""
                    />
                    <ArrowUpRight
                      aria-hidden="true"
                      className="h-4 w-4 text-muted-foreground transition-colors group-hover:text-primary"
                    />
                  </div>
                  <h3 className="mt-4 font-serif text-[1.25rem] font-semibold leading-tight tracking-tight text-foreground">
                    {member.display_name}
                  </h3>
                  <p className="mt-1 text-xs font-medium text-muted-foreground">
                    @{member.username}
                  </p>
                  {member.affiliation ? (
                    <p className="mt-2 text-xs text-muted-foreground">
                      {member.affiliation}
                    </p>
                  ) : null}
                  {member.bio ? (
                    <p className="mt-3 line-clamp-2 text-sm leading-6 text-muted-foreground">
                      {member.bio}
                    </p>
                  ) : null}
                  {member.research_interests?.length ? (
                    <div className="mt-4 flex flex-wrap gap-1.5">
                      {member.research_interests.slice(0, 2).map((interest) => (
                        <span
                          key={interest}
                          className={cn(badgeVariants({variant: 'outline'}), 'bg-transparent')}
                        >
                          {interest}
                        </span>
                      ))}
                    </div>
                  ) : null}
                  <p className="mt-auto pt-5 text-xs font-medium text-[#4b5263]">
                    {tHome('people.contributions', {
                      count: Number(member.contributions),
                    })}
                  </p>
                </Link>
              ))}
            </div>
          ) : (
            <EmptyState
              className="mt-8"
              title={tHome('people.title')}
              description={tHome('people.empty')}
            />
          )}
        </div>
      </section>

      <section className="page-shell pb-16 pt-16 sm:pb-20 sm:pt-20">
        <div className="relative overflow-hidden rounded-lg border border-border bg-[#f1f1fb] p-7 sm:p-11 lg:p-14">
          <div
            aria-hidden="true"
            className="dot-grid pointer-events-none absolute inset-y-0 right-0 hidden w-1/3 opacity-60 lg:block"
          />
          <div className="relative max-w-3xl">
            <p className="eyebrow text-[#3c4764]">{tHome('cta.eyebrow')}</p>
            <h2 className="display-balance mt-3 font-serif text-3xl font-semibold leading-[1.1] tracking-[-0.025em] text-foreground sm:text-4xl">
              {tHome('cta.title')}
            </h2>
            <p className="mt-4 max-w-2xl text-pretty text-sm leading-7 text-muted-foreground sm:text-[0.9375rem]">
              {tHome('cta.description')}
            </p>
            <div className="mt-7 flex flex-wrap gap-2.5">
              <Link
                href="/articles/new"
                className={buttonVariants({size: 'lg'})}
              >
                {tHome('cta.articleCta')}
              </Link>
              <Link
                href="/experiments/new"
                className={buttonVariants({variant: 'outline', size: 'lg'})}
              >
                {tHome('cta.experimentCta')}
              </Link>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
