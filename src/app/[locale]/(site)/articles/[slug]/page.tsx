import type {Metadata, ResolvingMetadata} from 'next';
import {Pencil, ArrowLeft} from 'lucide-react';
import {hasLocale} from 'next-intl';
import {getTranslations} from 'next-intl/server';
import {cache} from 'react';
import {notFound} from 'next/navigation';
import {Link, getPathname} from '@/i18n/navigation';
import {routing} from '@/i18n/routing';
import {getSessionContext} from '@/lib/auth';
import {getPostComments} from '@/lib/comments';
import {buildArticleBibTeX} from '@/lib/citations';
import {excerptFromMarkdown, formatDate} from '@/lib/format';
import {
  mapPublicPostCards,
  normalizeRelated,
  type PublicPostCardRow,
} from '@/lib/post-cards';
import {
  getPublicSiteUrl,
  getSiteName,
} from '@/lib/supabase/config';
import {createClient} from '@/lib/supabase/server';
import {
  LICENSE_LABEL_KEYS,
  type AuthorRef,
  type ContentLanguage,
  type LicenseCode,
  type PostCardData,
  type PostModeration,
  type PostStatus,
} from '@/lib/types';
import {Avatar} from '@/components/ui/avatar';
import {Badge} from '@/components/ui/badge';
import {Alert} from '@/components/ui/alert';
import {buttonVariants} from '@/components/ui/button';
import {MarkdownContent} from '@/components/markdown-content';
import {VoteButtons} from '@/components/vote-buttons';
import {CiteButton} from '@/components/cite-button';
import {ReportDialog} from '@/components/report-dialog';
import {CommentsSection} from '@/components/comments-section';
import {ArticleCard, ExperimentCard} from '@/components/post-card';

interface AuthorRecord extends AuthorRef {
  bio: string | null;
  affiliation: string | null;
  location: string | null;
  research_interests: string[];
  is_demo: boolean;
}

interface ArticleRecord {
  id: string;
  slug: string;
  title: string;
  language: ContentLanguage;
  status: PostStatus;
  moderation_status: PostModeration;
  published_at: string | null;
  created_at: string;
  updated_at: string;
  is_demo: boolean;
  is_featured: boolean;
  deleted_at: string | null;
  author_id: string;
  upvote_count: number;
  downvote_count: number;
  comment_count: number;
  author: AuthorRecord;
  article: {
    subtitle: string;
    content_markdown: string;
    cover_image_url: string | null;
    license: LicenseCode;
    reading_minutes: number;
  };
  tags: Array<{id: string; slug: string; name: string}>;
}

interface RawTagRecord {
  id: string;
  slug: string;
  name: string;
}

interface RawPostTagRecord {
  tag: RawTagRecord | RawTagRecord[] | null;
}

interface RawArticleRecord {
  id: string;
  slug: string;
  title: string;
  language: ContentLanguage;
  status: PostStatus;
  moderation_status: PostModeration;
  published_at: string | null;
  created_at: string;
  updated_at: string;
  is_demo: boolean;
  is_featured: boolean;
  deleted_at: string | null;
  author_id: string;
  upvote_count: number;
  downvote_count: number;
  comment_count: number;
  author: AuthorRecord | AuthorRecord[] | null;
  article:
    | {
        subtitle: string;
        content_markdown: string;
        cover_image_url: string | null;
        license: LicenseCode;
        reading_minutes: number;
      }
    | Array<{
        subtitle: string;
        content_markdown: string;
        cover_image_url: string | null;
        license: LicenseCode;
        reading_minutes: number;
      }>
    | null;
  post_tags: RawPostTagRecord[] | null;
}

const getArticleRecord = cache(async (slug: string): Promise<ArticleRecord | null> => {
  const supabase = await createClient();
  const {data, error} = await supabase
    .from('posts')
    .select(
      `id, slug, title, language, status, moderation_status, published_at, created_at, updated_at, is_demo, is_featured, deleted_at, author_id, upvote_count, downvote_count, comment_count,
       author:profiles!posts_author_id_fkey(id, username, display_name, avatar_url, bio, affiliation, location, research_interests, is_demo, deleted_at),
       article:articles!inner(subtitle, content_markdown, cover_image_url, license, reading_minutes),
       post_tags(tag:tags!post_tags_tag_id_fkey(id, slug, name))`,
    )
    .eq('kind', 'article')
    .eq('slug', slug)
    .maybeSingle();

  if (error) {
    console.error('Article query failed:', error.message);
    return null;
  }
  if (!data) return null;

  const row = data as RawArticleRecord;
  const author = normalizeRelated(row.author);
  const article = normalizeRelated(row.article);
  if (!author || !article) return null;

  const tags = (row.post_tags ?? [])
    .map((postTag) => normalizeRelated(postTag.tag))
    .filter((tag): tag is {id: string; slug: string; name: string} => Boolean(tag));

  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    language: row.language,
    status: row.status,
    moderation_status: row.moderation_status,
    published_at: row.published_at,
    created_at: row.created_at,
    updated_at: row.updated_at,
    is_demo: row.is_demo,
    is_featured: row.is_featured,
    deleted_at: row.deleted_at,
    author_id: row.author_id,
    upvote_count: row.upvote_count,
    downvote_count: row.downvote_count,
    comment_count: row.comment_count,
    author,
    article,
    tags,
  };
});

export async function generateMetadata(
  {
    params,
  }: {
    params: Promise<{locale: string; slug: string}>;
  },
  parent: ResolvingMetadata,
): Promise<Metadata> {
  const {locale: rawLocale, slug} = await params;
  if (!hasLocale(routing.locales, rawLocale)) return {};
  const locale = rawLocale;
  const record = await getArticleRecord(slug);
  if (!record) notFound();

  const siteName = getSiteName();
  const description =
    record.article.subtitle ||
    excerptFromMarkdown(record.article.content_markdown, 160);
  const isPublic =
    record.status === 'published' &&
    record.moderation_status === 'visible' &&
    !record.deleted_at;
  const path = getPathname({
    locale,
    href: {pathname: '/articles/[slug]', params: {slug: record.slug}},
  });

  const parentMetadata = await parent;
  const previousOgImages = parentMetadata.openGraph?.images;
  const previousTwitterImages = parentMetadata.twitter?.images;
  const coverImage = record.article.cover_image_url
    ? [{url: record.article.cover_image_url, alt: record.title}]
    : null;

  return {
    title: record.title,
    description,
    alternates: {canonical: path},
    openGraph: {
      type: 'article',
      siteName,
      title: record.title,
      description,
      url: path,
      publishedTime: record.published_at ?? undefined,
      modifiedTime: record.updated_at,
      locale: record.language === 'pt-BR' ? 'pt_BR' : 'en_US',
      images: coverImage ?? previousOgImages,
    },
    twitter: {
      card: 'summary_large_image',
      title: record.title,
      description,
      images: coverImage ?? previousTwitterImages,
    },
    robots: isPublic ? {index: true, follow: true} : {index: false, follow: false},
  };
}

export default async function ArticlePage({
  params,
}: {
  params: Promise<{locale: string; slug: string}>;
}) {
  const {locale: rawLocale, slug} = await params;
  if (!hasLocale(routing.locales, rawLocale)) return null;
  const locale = rawLocale;
  const record = await getArticleRecord(slug);
  if (!record) notFound();

  const [
    tDetail,
    tForm,
    tCommon,
    tLicenses,
    tLanguages,
    tStatuses,
    session,
    supabase,
  ] = await Promise.all([
    getTranslations({locale, namespace: 'Articles.detail'}),
    getTranslations({locale, namespace: 'Articles.form'}),
    getTranslations({locale, namespace: 'Common'}),
    getTranslations({locale, namespace: 'Licenses'}),
    getTranslations({locale, namespace: 'LanguageNames'}),
    getTranslations({locale, namespace: 'Statuses'}),
    getSessionContext(),
    createClient(),
  ]);

  const isPublic =
    record.status === 'published' &&
    record.moderation_status === 'visible' &&
    !record.deleted_at;
  const currentProfileId = session.profile?.id ?? null;
  const isAuthor = currentProfileId === record.author_id;
  const signedIn = Boolean(session.user && session.profile);
  const authorDeleted = Boolean(record.author.deleted_at);
  const authorName = authorDeleted ? tCommon('deletedProfile') : record.author.display_name;
  const articlePath = getPathname({
    locale,
    href: {pathname: '/articles/[slug]', params: {slug: record.slug}},
  });
  const siteName = getSiteName();
  const absoluteUrl = `${getPublicSiteUrl()}${articlePath}`;
  const bibtex = buildArticleBibTeX({
    title: record.title,
    authors: [authorName],
    publishedAt: record.published_at ?? record.created_at,
    url: absoluteUrl,
    siteName,
    language: record.language,
    license: record.article.license,
  });

  const [comments, linkedResult, relatedResult, experimentCardsResult, articleCardsResult] =
    await Promise.all([
      isPublic ? getPostComments(record.id) : Promise.resolve({comments: [], visibleCount: 0}),
      isPublic
        ? supabase
            .from('article_experiments')
            .select('experiment_id')
            .eq('article_id', record.id)
        : Promise.resolve({data: [], error: null}),
      isPublic && record.tags.length > 0
        ? supabase
            .from('post_tags')
            .select('post_id')
            .in(
              'tag_id',
              record.tags.map((tag) => tag.id),
            )
            .neq('post_id', record.id)
        : Promise.resolve({data: [], error: null}),
      isPublic
        ? supabase.rpc('public_post_cards', {
            p_kind: 'experiment',
            p_limit: 50,
            p_offset: 0,
          })
        : Promise.resolve({data: [], error: null}),
      isPublic
        ? supabase.rpc('public_post_cards', {
            p_kind: 'article',
            p_limit: 50,
            p_offset: 0,
          })
        : Promise.resolve({data: [], error: null}),
    ]);

  const [voteResult] = isPublic && currentProfileId
    ? await Promise.all([
        supabase
          .from('votes')
          .select('value')
          .eq('post_id', record.id)
          .eq('profile_id', currentProfileId)
          .maybeSingle(),
      ])
    : [{data: null}];

  const currentVote =
    voteResult.data?.value === 1 || voteResult.data?.value === -1
      ? voteResult.data.value
      : 0;

  const linkedIds = new Set(
    ((linkedResult.data ?? []) as Array<{experiment_id: string}>).map(
      (link) => link.experiment_id,
    ),
  );
  const sharedIds = new Set(
    ((relatedResult.data ?? []) as Array<{post_id: string}>).map(
      (link) => link.post_id,
    ),
  );

  const linkedExperiments: PostCardData[] = mapPublicPostCards(
    (experimentCardsResult.data ?? []) as PublicPostCardRow[],
  ).cards
    .filter((card) => linkedIds.has(card.id))
    .slice(0, 2);

  const relatedArticles: PostCardData[] = mapPublicPostCards(
    (articleCardsResult.data ?? []) as PublicPostCardRow[],
  ).cards
    .filter((card) => sharedIds.has(card.id) && card.id !== record.id)
    .slice(0, 2);

  return (
    <article className="article-shell py-8 sm:py-12">
      <Link
        href="/articles"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft aria-hidden="true" className="h-4 w-4" />
        {tDetail('back')}
      </Link>

      <header className="mt-8">
        <div className="flex flex-wrap items-center gap-2">
          <span className="eyebrow">{tDetail('eyebrow')}</span>
          {record.is_demo ? (
            <Badge variant="demo" title={tCommon('demoTooltip')}>
              {tCommon('demo')}
            </Badge>
          ) : null}
          {record.language !== locale ? (
            <Badge variant="outline">{tLanguages(record.language)}</Badge>
          ) : null}
        </div>

        <h1 className="display-balance mt-4 font-serif text-[2.35rem] font-semibold leading-[1.08] tracking-[-0.03em] text-foreground sm:text-5xl">
          {record.title}
        </h1>
        {record.article.subtitle ? (
          <p className="mt-4 font-serif text-xl leading-[1.45] text-[#4c5364] sm:text-[1.35rem]">
            {record.article.subtitle}
          </p>
        ) : null}

        <div className="mt-7 flex flex-wrap items-center justify-between gap-4 border-y border-border py-4">
          <div className="flex min-w-0 items-center gap-3">
            <Avatar name={authorName} src={record.author.avatar_url} size="md" alt="" />
            <div className="min-w-0">
              {authorDeleted ? (
                <p className="truncate text-sm font-semibold text-foreground">
                  {authorName}
                </p>
              ) : (
                <Link
                  href={{
                    pathname: '/people/[username]',
                    params: {username: record.author.username},
                  }}
                  className="truncate text-sm font-semibold text-foreground underline-offset-4 hover:underline"
                >
                  {authorName}
                </Link>
              )}
              <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
                {record.published_at ? (
                  <time dateTime={record.published_at}>
                    {formatDate(record.published_at, locale)}
                  </time>
                ) : null}
                {record.published_at ? <span aria-hidden="true">·</span> : null}
                <span>
                  {tCommon('readingTime', {
                    minutes: record.article.reading_minutes || 1,
                  })}
                </span>
              </div>
            </div>
          </div>

          {isAuthor ? (
            <Link
              href={{
                pathname: '/articles/[slug]/edit',
                params: {slug: record.slug},
              }}
              className={buttonVariants({variant: 'outline', size: 'sm'})}
            >
              <Pencil aria-hidden="true" />
              {tDetail('edit')}
            </Link>
          ) : null}
        </div>

        {record.status === 'draft' ? (
          <Alert variant="warning" className="mt-5">
            {tForm('draftNotice')}
          </Alert>
        ) : null}
        {record.status === 'archived' ? (
          <Alert variant="info" className="mt-5">
            {tDetail('archivedNotice')}
          </Alert>
        ) : null}
        {record.moderation_status !== 'visible' ? (
          <Alert variant="danger" className="mt-5">
            {tDetail('moderationNotice', {
              status: tStatuses(record.moderation_status),
            })}
          </Alert>
        ) : null}

        {record.tags.length > 0 ? (
          <div className="mt-5 flex flex-wrap gap-1.5">
            {record.tags.map((tag) => (
              <Link
                key={tag.slug}
                href={{pathname: '/articles', query: {tag: tag.slug}}}
                className="rounded-sm border border-border bg-card px-2 py-0.5 text-xs leading-5 text-muted-foreground transition-colors hover:border-[#c4bcad] hover:text-foreground"
              >
                {tag.name}
              </Link>
            ))}
          </div>
        ) : null}
      </header>

      {record.article.cover_image_url ? (
        // Covers are public user-provided URLs; the image optimizer is not used
        // because remote hosts are not known in advance.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={record.article.cover_image_url}
          alt={tDetail('coverAlt', {title: record.title})}
          className="mt-8 aspect-[16/9] w-full rounded-lg border border-border object-cover"
        />
      ) : null}

      <div className="mt-9">
        <MarkdownContent content={record.article.content_markdown} />
      </div>

      {isPublic ? (
        <>
          <div className="mt-10 space-y-6 border-t border-border pt-7">
            <VoteButtons
              postId={record.id}
              postAuthorId={record.author_id}
              upvotes={record.upvote_count}
              downvotes={record.downvote_count}
              currentProfileId={currentProfileId}
              currentVote={currentVote}
              loginNext={articlePath}
            />
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <CiteButton bibtex={bibtex} />
              {signedIn && !isAuthor ? (
                <ReportDialog
                  locale={locale}
                  targetType="post"
                  targetId={record.id}
                />
              ) : null}
              <span className="text-xs text-muted-foreground">
                {tForm('license')}:{' '}
                {tLicenses(LICENSE_LABEL_KEYS[record.article.license])}
              </span>
            </div>
          </div>

          {linkedExperiments.length > 0 ? (
            <section className="mt-12 border-t border-border pt-8">
              <h2 className="font-serif text-2xl font-semibold tracking-tight text-foreground">
                {tDetail('linkedExperiments')}
              </h2>
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                {linkedExperiments.map((experiment) => (
                  <ExperimentCard key={experiment.id} post={experiment} />
                ))}
              </div>
            </section>
          ) : null}

          {relatedArticles.length > 0 ? (
            <section className="mt-12 border-t border-border pt-8">
              <h2 className="font-serif text-2xl font-semibold tracking-tight text-foreground">
                {tDetail('relatedTitle')}
              </h2>
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                {relatedArticles.map((article) => (
                  <ArticleCard key={article.id} post={article} />
                ))}
              </div>
            </section>
          ) : null}
        </>
      ) : null}

      <section className="mt-12 rounded-lg border border-border bg-[#faf8f3] p-5 sm:p-6">
        <div className="flex items-start gap-4">
          <Avatar name={authorName} src={record.author.avatar_url} size="lg" alt="" />
          <div className="min-w-0">
            {authorDeleted ? (
              <p className="text-sm font-semibold text-foreground">{authorName}</p>
            ) : (
              <Link
                href={{
                  pathname: '/people/[username]',
                  params: {username: record.author.username},
                }}
                className="text-sm font-semibold text-foreground underline-offset-4 hover:underline"
              >
                {authorName}
              </Link>
            )}
            {record.author.affiliation ? (
              <p className="mt-0.5 text-xs text-muted-foreground">
                {record.author.affiliation}
              </p>
            ) : null}
            {record.author.bio ? (
              <p className="mt-2 text-sm leading-6 text-muted-foreground">
                {record.author.bio}
              </p>
            ) : null}
          </div>
        </div>
      </section>

      {isPublic ? (
        <CommentsSection
          postId={record.id}
          comments={comments.comments}
          visibleCount={comments.visibleCount}
          currentProfileId={currentProfileId}
          loginNext={articlePath}
          locale={locale}
        />
      ) : null}
    </article>
  );
}
