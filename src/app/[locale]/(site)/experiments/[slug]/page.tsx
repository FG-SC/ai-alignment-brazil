import type {Metadata, ResolvingMetadata} from 'next';
import {
  ArrowLeft,
  Code2,
  Download,
  ExternalLink,
  Pencil,
  TriangleAlert,
} from 'lucide-react';
import {hasLocale} from 'next-intl';
import {getTranslations} from 'next-intl/server';
import {notFound} from 'next/navigation';
import {cache} from 'react';
import {Link, getPathname} from '@/i18n/navigation';
import {routing} from '@/i18n/routing';
import {getSessionContext, isStaffRole} from '@/lib/auth';
import {buildExperimentBibTeX} from '@/lib/citations';
import {getPostComments} from '@/lib/comments';
import {formatDate, formatDateTime, formatNumber} from '@/lib/format';
import {archiveUrl} from '@/lib/github';
import {
  mapPublicPostCards,
  normalizeRelated,
  type PublicPostCardRow,
} from '@/lib/post-cards';
import {getPublicSiteUrl, getSiteName} from '@/lib/supabase/config';
import {createClient} from '@/lib/supabase/server';
import {
  LICENSE_LABEL_KEYS,
  type AuthorRef,
  type ContentLanguage,
  type ExperimentStage,
  type LicenseCode,
  type PostCardData,
  type PostModeration,
  type PostStatus,
  type ResearchCategory,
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
import {ArticleCard} from '@/components/post-card';

interface ExperimentAuthorRecord extends AuthorRef {
  bio: string | null;
  affiliation: string | null;
  location: string | null;
  research_interests: string[];
  is_demo: boolean;
}

interface RepositoryRecord {
  url: string;
  owner: string;
  repo_name: string;
  branch: string | null;
  commit_hash: string | null;
  installation_markdown: string;
  description: string | null;
  language: string | null;
  stars: number | null;
  license: string | null;
  repo_updated_at: string | null;
  fetched_at: string | null;
}

interface ExperimentContent {
  summary: string;
  research_question: string;
  hypothesis: string;
  category: ResearchCategory;
  stage: ExperimentStage;
  methodology: string;
  models: string[];
  datasets: string[];
  metrics: string[];
  results: string;
  conclusions: string;
  limitations: string;
  future_directions: string;
  contributors: string[];
  license: LicenseCode;
  sensitive: boolean;
  sensitive_approved_at: string | null;
}

interface ExperimentRecord {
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
  author: ExperimentAuthorRecord;
  experiment: ExperimentContent;
  repository: RepositoryRecord | null;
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

interface RawExperimentRecord {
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
  author: ExperimentAuthorRecord | ExperimentAuthorRecord[] | null;
  experiment: ExperimentContent | ExperimentContent[] | null;
  post_tags: RawPostTagRecord[] | null;
}

const getExperimentRecord = cache(
  async (slug: string): Promise<ExperimentRecord | null> => {
    const supabase = await createClient();
    const {data, error} = await supabase
      .from('posts')
      .select(
        `id, slug, title, language, status, moderation_status, published_at, created_at, updated_at, is_demo, is_featured, deleted_at, author_id, upvote_count, downvote_count, comment_count,
         author:profiles!posts_author_id_fkey(id, username, display_name, avatar_url, bio, affiliation, location, research_interests, is_demo, deleted_at),
         experiment:experiments!inner(summary, research_question, hypothesis, category, stage, methodology, models, datasets, metrics, results, conclusions, limitations, future_directions, contributors, license, sensitive, sensitive_approved_at),
         post_tags(tag:tags!post_tags_tag_id_fkey(id, slug, name))`,
      )
      .eq('kind', 'experiment')
      .eq('slug', slug)
      .maybeSingle();

    if (error) {
      console.error('Experiment query failed:', error.message);
      return null;
    }
    if (!data) return null;

    const row = data as RawExperimentRecord;
    const author = normalizeRelated(row.author);
    const experiment = normalizeRelated(row.experiment);
    if (!author || !experiment) return null;

    const {data: repositoryData, error: repositoryError} = await supabase
      .from('experiment_repositories')
      .select(
        'url, owner, repo_name, branch, commit_hash, installation_markdown, description, language, stars, license, repo_updated_at, fetched_at',
      )
      .eq('experiment_id', row.id)
      .maybeSingle();
    if (repositoryError) {
      console.error('Experiment repository query failed:', repositoryError.message);
    }
    const repository = normalizeRelated(repositoryData as RepositoryRecord | null);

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
      experiment,
      repository,
      tags,
    };
  },
);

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
  const record = await getExperimentRecord(slug);
  if (!record) notFound();

  const siteName = getSiteName();
  const isPublic =
    record.status === 'published' &&
    record.moderation_status === 'visible' &&
    !record.deleted_at &&
    (!record.experiment.sensitive ||
      Boolean(record.experiment.sensitive_approved_at));
  const description =
    record.experiment.summary || record.experiment.research_question;
  const path = getPathname({
    locale,
    href: {pathname: '/experiments/[slug]', params: {slug: record.slug}},
  });

  const parentMetadata = await parent;
  const previousOgImages = parentMetadata.openGraph?.images;
  const previousTwitterImages = parentMetadata.twitter?.images;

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
      images: previousOgImages,
    },
    twitter: {
      card: 'summary_large_image',
      title: record.title,
      description,
      images: previousTwitterImages,
    },
    robots: isPublic ? {index: true, follow: true} : {index: false, follow: false},
  };
}

function InfoList({label, items}: {label: string; items: string[]}) {
  const clean = items.map((item) => item.trim()).filter(Boolean);
  if (clean.length === 0) return null;
  return (
    <div className="border-b border-border p-5 last:border-b-0">
      <p className="eyebrow">{label}</p>
      <ul className="mt-3 space-y-1.5 text-sm leading-6 text-secondary-foreground">
        {clean.map((item) => (
          <li key={item} className="flex gap-2.5">
            <span
              aria-hidden="true"
              className="mt-[0.55rem] h-1 w-1 shrink-0 rounded-full bg-[#9d9688]"
            />
            <span>{item}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function RepoCard({
  repository,
  installation,
  locale,
  tRepo,
}: {
  repository: RepositoryRecord;
  installation: string;
  locale: string;
  tRepo: Awaited<ReturnType<typeof getTranslations>>;
}) {
  const hasMetadata =
    Boolean(repository.description) ||
    repository.language !== null ||
    repository.stars !== null ||
    repository.license !== null ||
    repository.repo_updated_at !== null;

  return (
    <section className="mt-8 overflow-hidden rounded-lg border border-[#d5cec0] bg-[#f8f6f0]">
      <div className="border-b border-[#e1dacd] p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <p className="eyebrow inline-flex items-center gap-2">
              <Code2 aria-hidden="true" className="h-4 w-4" />
              {tRepo('title')}
            </p>
            <p className="mt-2 break-all font-mono text-sm text-foreground">
              {repository.owner}/{repository.repo_name}
            </p>
            {repository.description ? (
              <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
                {repository.description}
              </p>
            ) : null}
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">
            <a
              href={repository.url}
              target="_blank"
              rel="noopener noreferrer"
              className={buttonVariants({variant: 'outline', size: 'sm'})}
            >
              {tRepo('viewRepository')}
              <ExternalLink aria-hidden="true" />
            </a>
            <a
              href={archiveUrl(repository)}
              target="_blank"
              rel="noopener noreferrer"
              className={buttonVariants({variant: 'ghost', size: 'sm'})}
            >
              {tRepo('downloadArchive')}
              <Download aria-hidden="true" />
            </a>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap gap-x-6 gap-y-3 text-xs text-muted-foreground">
          {repository.branch ? (
            <span>
              <span className="text-[#4b5263]">{tRepo('branch')}:</span>{' '}
              <code className="font-mono">{repository.branch}</code>
            </span>
          ) : null}
          {repository.commit_hash ? (
            <span>
              <span className="text-[#4b5263]">{tRepo('commit')}:</span>{' '}
              <code className="font-mono" title={repository.commit_hash}>
                {repository.commit_hash.slice(0, 10)}
              </code>
            </span>
          ) : null}
          {repository.language ? (
            <span>
              <span className="text-[#4b5263]">{tRepo('language')}:</span>{' '}
              {repository.language}
            </span>
          ) : null}
          {repository.stars !== null ? (
            <span>
              <span className="text-[#4b5263]">{tRepo('stars')}:</span>{' '}
              {formatNumber(repository.stars, locale)}
            </span>
          ) : null}
          {repository.license ? (
            <span>
              <span className="text-[#4b5263]">{tRepo('license')}:</span>{' '}
              {repository.license}
            </span>
          ) : null}
          {repository.repo_updated_at ? (
            <span>
              <span className="text-[#4b5263]">{tRepo('repoUpdatedAt')}:</span>{' '}
              {formatDate(repository.repo_updated_at, locale)}
            </span>
          ) : null}
        </div>
        {!hasMetadata ? (
          <p className="mt-4 text-xs text-muted-foreground">
            {tRepo('metadataUnavailable')}
          </p>
        ) : null}
      </div>

      <div className="p-5 sm:p-6">
        <Alert variant="warning">
          <TriangleAlert
            aria-hidden="true"
            className="mt-0.5 h-4 w-4 shrink-0"
          />
          <span>{tRepo('securityWarning')}</span>
        </Alert>

        {installation.trim() ? (
          <div className="mt-5">
            <h3 className="font-serif text-xl font-semibold tracking-tight text-foreground">
              {tRepo('installationTitle')}
            </h3>
            <div className="mt-2">
              <MarkdownContent content={installation} compact />
            </div>
            <p className="mt-2 text-xs leading-5 text-muted-foreground">
              {tRepo('installHint')}
            </p>
          </div>
        ) : null}

        {repository.fetched_at ? (
          <p className="mt-4 text-[0.7rem] text-muted-foreground">
            {tRepo('metadataFetchedAt')}:{' '}
            {formatDateTime(repository.fetched_at, locale)}
          </p>
        ) : null}
      </div>
    </section>
  );
}

export default async function ExperimentPage({
  params,
}: {
  params: Promise<{locale: string; slug: string}>;
}) {
  const {locale: rawLocale, slug} = await params;
  if (!hasLocale(routing.locales, rawLocale)) return null;
  const locale = rawLocale;
  const record = await getExperimentRecord(slug);
  if (!record) notFound();

  const [
    tDetail,
    tForm,
    tCommon,
    tRepo,
    tLicenses,
    tLanguages,
    tStatuses,
    tCategories,
    tStages,
    session,
    supabase,
  ] = await Promise.all([
    getTranslations({locale, namespace: 'Experiments.detail'}),
    getTranslations({locale, namespace: 'Experiments.form'}),
    getTranslations({locale, namespace: 'Common'}),
    getTranslations({locale, namespace: 'Repository'}),
    getTranslations({locale, namespace: 'Licenses'}),
    getTranslations({locale, namespace: 'LanguageNames'}),
    getTranslations({locale, namespace: 'Statuses'}),
    getTranslations({locale, namespace: 'Categories'}),
    getTranslations({locale, namespace: 'Stages'}),
    getSessionContext(),
    createClient(),
  ]);

  const experiment = record.experiment;
  const requiresReview =
    experiment.sensitive && !experiment.sensitive_approved_at;
  const isPublic =
    record.status === 'published' &&
    record.moderation_status === 'visible' &&
    !record.deleted_at &&
    !requiresReview;
  const currentProfileId = session.profile?.id ?? null;
  const isAuthor = currentProfileId === record.author_id;
  const signedIn = Boolean(session.user && session.profile);
  const staff = isStaffRole(session.role);
  const authorDeleted = Boolean(record.author.deleted_at);
  const authorName = authorDeleted
    ? tCommon('deletedProfile')
    : record.author.display_name;
  const experimentPath = getPathname({
    locale,
    href: {pathname: '/experiments/[slug]', params: {slug: record.slug}},
  });
  const siteName = getSiteName();
  const absoluteUrl = `${getPublicSiteUrl()}${experimentPath}`;

  const [comments, versionResult, linkedArticlesResult, articleCardsResult] =
    await Promise.all([
      isPublic
        ? getPostComments(record.id)
        : Promise.resolve({comments: [], visibleCount: 0}),
      supabase
        .from('experiment_versions')
        .select('version_number')
        .eq('experiment_id', record.id)
        .order('version_number', {ascending: false})
        .limit(1)
        .maybeSingle(),
      isPublic
        ? supabase
            .from('article_experiments')
            .select('article_id')
            .eq('experiment_id', record.id)
        : Promise.resolve({data: [], error: null}),
      isPublic
        ? supabase.rpc('public_post_cards', {
            p_kind: 'article',
            p_limit: 50,
            p_offset: 0,
          })
        : Promise.resolve({data: [], error: null}),
    ]);

  const [voteResult] =
    isPublic && currentProfileId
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
  const versionNumber =
    typeof versionResult.data?.version_number === 'number'
      ? versionResult.data.version_number
      : null;

  const linkedArticleIds = new Set(
    ((linkedArticlesResult.data ?? []) as Array<{article_id: string}>).map(
      (link) => link.article_id,
    ),
  );
  const linkedArticles: PostCardData[] = mapPublicPostCards(
    (articleCardsResult.data ?? []) as PublicPostCardRow[],
  ).cards
    .filter((card) => linkedArticleIds.has(card.id))
    .slice(0, 2);

  const citationAuthors = Array.from(
    new Set(
      [authorName, ...experiment.contributors]
        .map((name) => name.trim())
        .filter(Boolean),
    ),
  );
  const bibtex = buildExperimentBibTeX({
    title: record.title,
    authors: citationAuthors,
    publishedAt: record.published_at ?? record.created_at,
    url: absoluteUrl,
    siteName,
    version: versionNumber,
    repositoryUrl: record.repository?.url ?? null,
    commitHash: record.repository?.commit_hash ?? null,
    license: experiment.license,
  });

  type SectionKey =
    | 'researchQuestion'
    | 'hypothesis'
    | 'methodology'
    | 'results'
    | 'conclusions'
    | 'limitations'
    | 'futureDirections';
  const allSections: Array<{key: SectionKey; content: string}> = [
    {key: 'researchQuestion', content: experiment.research_question},
    {key: 'hypothesis', content: experiment.hypothesis},
    {key: 'methodology', content: experiment.methodology},
    {key: 'results', content: experiment.results},
    {key: 'conclusions', content: experiment.conclusions},
    {key: 'limitations', content: experiment.limitations},
    {key: 'futureDirections', content: experiment.future_directions},
  ];
  const sections = allSections.filter((section) => Boolean(section.content?.trim()));

  const tags = record.tags;

  return (
    <div className="page-shell py-8 sm:py-12">
      <div className="mx-auto max-w-5xl">
        <Link
          href="/experiments"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft aria-hidden="true" className="h-4 w-4" />
          {tDetail('back')}
        </Link>

        <header className="mt-8">
          <div className="flex flex-wrap items-center gap-2">
            <span className="eyebrow">
              {tCategories(`${experiment.category}.name`)}
            </span>
            {record.is_demo ? (
              <Badge variant="demo" title={tCommon('demoTooltip')}>
                {tCommon('demo')}
              </Badge>
            ) : null}
            {record.language !== locale ? (
              <Badge variant="outline">{tLanguages(record.language)}</Badge>
            ) : null}
            <Badge variant="neutral">{tStages(experiment.stage)}</Badge>
            {experiment.sensitive ? (
              <Badge variant="warning">{tDetail('sensitiveBadge')}</Badge>
            ) : null}
            {versionNumber ? (
              <Badge variant="outline">
                {tDetail('version', {version: versionNumber})}
              </Badge>
            ) : null}
          </div>

          <h1 className="display-balance mt-4 max-w-4xl font-serif text-[2.35rem] font-semibold leading-[1.08] tracking-[-0.03em] text-foreground sm:text-5xl">
            {record.title}
          </h1>
          {experiment.summary ? (
            <p className="mt-4 max-w-3xl text-pretty text-base leading-7 text-[#4c5364] sm:text-[1.0625rem] sm:leading-8">
              {experiment.summary}
            </p>
          ) : null}

          <div className="mt-7 flex flex-wrap items-center justify-between gap-4 border-y border-border py-4">
            <div className="flex min-w-0 items-center gap-3">
              <Avatar
                name={authorName}
                src={record.author.avatar_url}
                size="md"
                alt=""
              />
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
                  <span>{tStages(experiment.stage)}</span>
                </div>
              </div>
            </div>

            {isAuthor ? (
              <Link
                href={{
                  pathname: '/experiments/[slug]/edit',
                  params: {slug: record.slug},
                }}
                className={buttonVariants({variant: 'outline', size: 'sm'})}
              >
                <Pencil aria-hidden="true" />
                {tDetail('edit')}
              </Link>
            ) : null}
          </div>

          <div className="mt-5 space-y-3">
            {record.status === 'draft' ? (
              <Alert variant="warning">{tForm('draftNotice')}</Alert>
            ) : null}
            {record.status === 'archived' ? (
              <Alert variant="info">{tDetail('archivedNotice')}</Alert>
            ) : null}
            {record.moderation_status !== 'visible' ? (
              <Alert variant="danger">
                {tDetail('moderationNotice', {
                  status: tStatuses(record.moderation_status),
                })}
              </Alert>
            ) : null}
            {requiresReview && isAuthor ? (
              <Alert variant="warning">{tDetail('sensitivePendingAuthor')}</Alert>
            ) : null}
            {requiresReview && staff && !isAuthor ? (
              <Alert variant="warning">{tDetail('sensitivePendingStaff')}</Alert>
            ) : null}
            {isPublic && experiment.sensitive ? (
              <Alert variant="info">{tDetail('sensitiveApproved')}</Alert>
            ) : null}
          </div>

          {tags.length > 0 ? (
            <div className="mt-5 flex flex-wrap gap-1.5">
              {tags.map((tag) => (
                <Link
                  key={tag.slug}
                  href={{pathname: '/experiments', query: {tag: tag.slug}}}
                  className="rounded-sm border border-border bg-card px-2 py-0.5 text-xs leading-5 text-muted-foreground transition-colors hover:border-[#c4bcad] hover:text-foreground"
                >
                  {tag.name}
                </Link>
              ))}
            </div>
          ) : null}
        </header>

        {record.repository ? (
          <RepoCard
            repository={record.repository}
            installation={record.repository.installation_markdown}
            locale={locale}
            tRepo={tRepo}
          />
        ) : (
          <div className="mt-8 flex items-start gap-3 rounded-lg border border-dashed border-[#d3ccbe] bg-[#faf8f3] px-4 py-3 text-sm text-muted-foreground">
            <Code2 aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
            <p>{tRepo('noRepository')}</p>
          </div>
        )}

        <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_19rem] lg:gap-10">
          <div className="min-w-0">
            {sections.length > 0 ? (
              <div className="space-y-9">
                {sections.map((section) => (
                  <section key={section.key}>
                    <h2 className="font-serif text-[1.7rem] font-semibold leading-tight tracking-[-0.02em] text-foreground">
                      {tDetail(section.key)}
                    </h2>
                    <div className="mt-2">
                      <MarkdownContent content={section.content} />
                    </div>
                  </section>
                ))}
              </div>
            ) : null}
          </div>

          <aside className="self-start overflow-hidden rounded-lg border border-border bg-card lg:sticky lg:top-24">
            <div className="border-b border-border p-5">
              <p className="eyebrow">{tDetail('category')}</p>
              <p className="mt-1.5 text-sm font-medium text-foreground">
                {tCategories(`${experiment.category}.name`)}
              </p>
            </div>
            <div className="border-b border-border p-5">
              <p className="eyebrow">{tDetail('stage')}</p>
              <div className="mt-2">
                <Badge variant="neutral">{tStages(experiment.stage)}</Badge>
              </div>
            </div>
            <InfoList label={tDetail('contributors')} items={experiment.contributors} />
            <InfoList label={tDetail('models')} items={experiment.models} />
            <InfoList label={tDetail('datasets')} items={experiment.datasets} />
            <InfoList label={tDetail('metrics')} items={experiment.metrics} />
            <div className="p-5">
              <p className="eyebrow">{tForm('license')}</p>
              <p className="mt-1.5 text-sm font-medium text-foreground">
                {tLicenses(LICENSE_LABEL_KEYS[experiment.license])}
              </p>
            </div>
          </aside>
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
                loginNext={experimentPath}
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
                  {tDetail('versioningNote')}
                </span>
              </div>
            </div>

            {linkedArticles.length > 0 ? (
              <section className="mt-12 border-t border-border pt-8">
                <h2 className="font-serif text-2xl font-semibold tracking-tight text-foreground">
                  {tDetail('linkedArticles')}
                </h2>
                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  {linkedArticles.map((article) => (
                    <ArticleCard key={article.id} post={article} />
                  ))}
                </div>
              </section>
            ) : null}
          </>
        ) : null}

        <section className="mt-12 rounded-lg border border-border bg-[#faf8f3] p-5 sm:p-6">
          <div className="flex items-start gap-4">
            <Avatar
              name={authorName}
              src={record.author.avatar_url}
              size="lg"
              alt=""
            />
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
            loginNext={experimentPath}
            locale={locale}
          />
        ) : null}
      </div>
    </div>
  );
}
