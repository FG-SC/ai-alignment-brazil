import {ArrowUpRight, Clock3} from 'lucide-react';
import {useLocale, useTranslations} from 'next-intl';
import {Link} from '@/i18n/navigation';
import {formatDate} from '@/lib/format';
import type {PostCardData, TagRef} from '@/lib/types';
import {Avatar} from '@/components/ui/avatar';
import {Badge} from '@/components/ui/badge';
import {cn} from '@/lib/cn';

function CardMeta({
  isDemo,
  contentType,
  isFeatured,
}: {
  isDemo: boolean;
  contentType: string;
  isFeatured: boolean;
}) {
  const t = useTranslations('Common');
  const tHome = useTranslations('Home.featured');

  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="eyebrow">{contentType}</span>
      {isFeatured ? (
        <span className="eyebrow text-primary">{tHome('eyebrow')}</span>
      ) : null}
      {isDemo ? (
        <Badge variant="demo" title={t('demoTooltip')}>
          {t('demo')}
        </Badge>
      ) : null}
    </div>
  );
}

function LanguageBadge({
  contentLanguage,
  uiLocale,
}: {
  contentLanguage: string;
  uiLocale: string;
}) {
  const t = useTranslations('LanguageNames');
  if (contentLanguage === uiLocale) return null;
  return <Badge variant="outline">{t(contentLanguage)}</Badge>;
}

function TagLinks({
  tags,
  kind,
}: {
  tags: TagRef[];
  kind: 'article' | 'experiment';
}) {
  if (tags.length === 0) return null;
  const pathname = kind === 'article' ? '/articles' : '/experiments';

  return (
    <div className="flex flex-wrap gap-1.5">
      {tags.slice(0, 4).map((tag) => (
        <Link
          key={tag.slug}
          href={{pathname, query: {tag: tag.slug}}}
          className="rounded-sm border border-border bg-background px-2 py-0.5 text-[0.6875rem] leading-5 text-muted-foreground transition-colors hover:border-[#c4bcad] hover:text-foreground"
        >
          {tag.name}
        </Link>
      ))}
    </div>
  );
}

function AuthorLine({post}: {post: PostCardData}) {
  const t = useTranslations('Common');
  const locale = useLocale();
  const authorDeleted = Boolean(post.author.deleted_at);
  const authorName = authorDeleted
    ? t('deletedProfile')
    : post.author.display_name;

  const authorContent = (
    <>
      <Avatar
        name={authorName}
        src={post.author.avatar_url}
        size="xs"
        alt=""
      />
      <span className="truncate">{authorName}</span>
    </>
  );

  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
      {authorDeleted ? (
        <span className="inline-flex min-w-0 items-center gap-1.5">
          {authorContent}
        </span>
      ) : (
        <Link
          href={{
            pathname: '/people/[username]',
            params: {username: post.author.username},
          }}
          className="inline-flex min-w-0 items-center gap-1.5 font-medium text-secondary-foreground transition-colors hover:text-primary"
        >
          {authorContent}
        </Link>
      )}
      {post.published_at ? (
        <>
          <span aria-hidden="true">·</span>
          <time dateTime={post.published_at}>
            {formatDate(post.published_at, locale)}
          </time>
        </>
      ) : null}
    </div>
  );
}

function ArticleTitleLink({post}: {post: PostCardData}) {
  return (
    <Link
      href={{pathname: '/articles/[slug]', params: {slug: post.slug}}}
      className="group/title mt-3 block"
    >
      <h3 className="font-serif text-[1.45rem] font-semibold leading-[1.2] tracking-[-0.015em] text-foreground decoration-transparent underline-offset-[0.2em] transition-colors group-hover/title:underline group-hover/title:decoration-border">
        {post.title}
      </h3>
    </Link>
  );
}

function ExperimentTitleLink({post}: {post: PostCardData}) {
  return (
    <Link
      href={{pathname: '/experiments/[slug]', params: {slug: post.slug}}}
      className="group/title mt-3 block"
    >
      <h3 className="font-serif text-[1.45rem] font-semibold leading-[1.2] tracking-[-0.015em] text-foreground decoration-transparent underline-offset-[0.2em] transition-colors group-hover/title:underline group-hover/title:decoration-border">
        {post.title}
      </h3>
    </Link>
  );
}

export function ArticleCard({
  post,
  className,
  showCover = false,
}: {
  post: PostCardData;
  className?: string;
  showCover?: boolean;
}) {
  const tArticles = useTranslations('Articles.detail');
  const tCommon = useTranslations('Common');
  const locale = useLocale();
  const article = post.article;

  return (
    <article
      className={cn(
        'flex h-full flex-col rounded-lg border border-border bg-card p-5 transition-colors hover:border-[#c9c1b2] sm:p-6',
        className,
      )}
    >
      {showCover && article?.cover_image_url ? (
        // Covers are public user-provided URLs; no need for the image optimizer.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={article.cover_image_url}
          alt={tArticles('coverAlt', {title: post.title})}
          loading="lazy"
          className="mb-5 aspect-[16/9] w-full rounded-md border border-border object-cover"
        />
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <CardMeta
          isDemo={post.is_demo}
          contentType={tArticles('eyebrow')}
          isFeatured={post.is_featured}
        />
        <LanguageBadge contentLanguage={post.language} uiLocale={locale} />
      </div>

      <ArticleTitleLink post={post} />

      {article?.subtitle ? (
        <p className="mt-2 line-clamp-3 text-pretty text-sm leading-6 text-muted-foreground">
          {article.subtitle}
        </p>
      ) : null}

      <div className="mt-auto pt-5">
        {post.tags.length > 0 ? (
          <div className="mb-4">
            <TagLinks tags={post.tags} kind="article" />
          </div>
        ) : null}
        <div className="flex items-center justify-between gap-3">
          <AuthorLine post={post} />
          {article?.reading_minutes ? (
            <span className="inline-flex shrink-0 items-center gap-1 text-xs text-muted-foreground">
              <Clock3 aria-hidden="true" className="h-3.5 w-3.5" />
              {tCommon('readingTime', {minutes: article.reading_minutes})}
            </span>
          ) : null}
        </div>
      </div>
    </article>
  );
}

export function ExperimentCard({
  post,
  className,
}: {
  post: PostCardData;
  className?: string;
}) {
  const t = useTranslations('Experiments');
  const tCommon = useTranslations('Common');
  const tCategories = useTranslations('Categories');
  const tStages = useTranslations('Stages');
  const locale = useLocale();
  const experiment = post.experiment;

  return (
    <article
      className={cn(
        'group flex h-full flex-col rounded-lg border border-border bg-card p-5 transition-colors hover:border-[#c9c1b2] sm:p-6',
        className,
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="eyebrow">
            {experiment
              ? tCategories(`${experiment.category}.name`)
              : t('detail.eyebrow')}
          </span>
          {post.is_demo ? (
            <Badge variant="demo" title={tCommon('demoTooltip')}>
              {tCommon('demo')}
            </Badge>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {experiment?.sensitive ? (
            <Badge variant="warning">{t('detail.sensitiveBadge')}</Badge>
          ) : null}
          {experiment ? (
            <Badge variant="neutral">{tStages(experiment.stage)}</Badge>
          ) : null}
          <LanguageBadge contentLanguage={post.language} uiLocale={locale} />
        </div>
      </div>

      <ExperimentTitleLink post={post} />

      {experiment?.summary ? (
        <p className="mt-2 line-clamp-3 text-pretty text-sm leading-6 text-muted-foreground">
          {experiment.summary}
        </p>
      ) : null}

      <div className="mt-auto pt-5">
        {post.tags.length > 0 ? (
          <div className="mb-4">
            <TagLinks tags={post.tags} kind="experiment" />
          </div>
        ) : null}
        <div className="flex items-center justify-between gap-3">
          <AuthorLine post={post} />
          <Link
            href={{pathname: '/experiments/[slug]', params: {slug: post.slug}}}
            aria-label={`${post.title} — ${t('detail.eyebrow')}`}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <ArrowUpRight aria-hidden="true" className="h-4 w-4" />
          </Link>
        </div>
      </div>
    </article>
  );
}
