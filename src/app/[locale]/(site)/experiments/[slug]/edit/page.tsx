import {ArrowLeft} from 'lucide-react';
import type {Metadata} from 'next';
import {hasLocale} from 'next-intl';
import {getTranslations} from 'next-intl/server';
import {notFound} from 'next/navigation';
import {Link} from '@/i18n/navigation';
import {routing} from '@/i18n/routing';
import {archiveExperimentAction} from '@/actions/experiments';
import {requireProfile} from '@/lib/auth';
import {normalizeRelated} from '@/lib/post-cards';
import type {
  ContentLanguage,
  ExperimentStage,
  LicenseCode,
  PostStatus,
  ResearchCategory,
} from '@/lib/types';
import {Alert} from '@/components/ui/alert';
import {ConfirmSubmitButton} from '@/components/confirm-submit-button';
import {ExperimentEditor} from '@/components/experiment-editor';

interface RawTagRecord {
  name: string;
}

interface RawPostTagRecord {
  tag: RawTagRecord | RawTagRecord[] | null;
}

interface RawExperimentEditRecord {
  id: string;
  slug: string;
  title: string;
  language: ContentLanguage;
  status: PostStatus;
  author_id: string;
  experiment:
    | {
        summary?: string | null;
        research_question?: string | null;
        hypothesis?: string | null;
        category?: ResearchCategory | null;
        stage?: ExperimentStage | null;
        methodology?: string | null;
        models?: string[] | null;
        datasets?: string[] | null;
        metrics?: string[] | null;
        results?: string | null;
        conclusions?: string | null;
        limitations?: string | null;
        future_directions?: string | null;
        contributors?: string[] | null;
        license?: LicenseCode | null;
        sensitive?: boolean | null;
        sensitive_approved_at?: string | null;
      }
    | Array<{
        summary?: string | null;
        research_question?: string | null;
        hypothesis?: string | null;
        category?: ResearchCategory | null;
        stage?: ExperimentStage | null;
        methodology?: string | null;
        models?: string[] | null;
        datasets?: string[] | null;
        metrics?: string[] | null;
        results?: string | null;
        conclusions?: string | null;
        limitations?: string | null;
        future_directions?: string | null;
        contributors?: string[] | null;
        license?: LicenseCode | null;
        sensitive?: boolean | null;
        sensitive_approved_at?: string | null;
      }>
    | null;
  post_tags: RawPostTagRecord[] | null;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{locale: string; slug: string}>;
}): Promise<Metadata> {
  const {locale} = await params;
  const t = await getTranslations({locale, namespace: 'Experiments.form'});
  return {title: t('editTitle'), robots: {index: false, follow: false}};
}

export default async function EditExperimentPage({
  params,
}: {
  params: Promise<{locale: string; slug: string}>;
}) {
  const {locale, slug} = await params;
  if (!hasLocale(routing.locales, locale)) return null;

  const context = await requireProfile(locale, {
    pathname: '/experiments/[slug]/edit',
    params: {slug},
  });

  const {data: rawPost, error: postError} = await context.supabase
    .from('posts')
    .select(
      `id, slug, title, language, status, author_id,
       experiment:experiments!inner(summary, research_question, hypothesis, category, stage, methodology, models, datasets, metrics, results, conclusions, limitations, future_directions, contributors, license, sensitive, sensitive_approved_at),
       post_tags(tag:tags!post_tags_tag_id_fkey(name))`,
    )
    .eq('kind', 'experiment')
    .eq('slug', slug)
    .maybeSingle();

  if (postError || !rawPost) notFound();
  const post = rawPost as RawExperimentEditRecord;
  if (post.author_id !== context.profile.id) notFound();
  const experiment = normalizeRelated(post.experiment);
  if (!experiment) notFound();

  const {data: repositoryData} = await context.supabase
    .from('experiment_repositories')
    .select('url, branch, commit_hash, installation_markdown')
    .eq('experiment_id', post.id)
    .maybeSingle();
  const repository = normalizeRelated(
    repositoryData as {
      url?: string | null;
      branch?: string | null;
      commit_hash?: string | null;
      installation_markdown?: string | null;
    } | null,
  );

  const [tDetail, tForm] = await Promise.all([
    getTranslations({locale, namespace: 'Experiments.detail'}),
    getTranslations({locale, namespace: 'Experiments.form'}),
  ]);
  const tags = (post.post_tags ?? [])
    .map((postTag) => normalizeRelated(postTag.tag)?.name)
    .filter((name): name is string => Boolean(name));

  const sensitivePending = Boolean(
    experiment.sensitive && !experiment.sensitive_approved_at,
  );

  return (
    <div className="page-shell py-10 sm:py-14">
      <div className="mx-auto max-w-5xl">
        <Link
          href={{pathname: '/experiments/[slug]', params: {slug: post.slug}}}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft aria-hidden="true" className="h-4 w-4" />
          {tDetail('back')}
        </Link>
        <div className="mt-6 max-w-2xl">
          <p className="eyebrow">{tDetail('eyebrow')}</p>
          <h1 className="mt-2 font-serif text-4xl font-semibold leading-tight tracking-[-0.025em] text-foreground sm:text-[2.7rem]">
            {tForm('editTitle')}
          </h1>
          <p className="mt-3 text-pretty text-sm leading-6 text-muted-foreground">
            {tForm('editDescription')}
          </p>
        </div>

        <div className="mt-6 space-y-3">
          {post.status === 'draft' ? (
            <Alert variant="warning">{tForm('draftNotice')}</Alert>
          ) : null}
          {post.status === 'archived' ? (
            <Alert variant="info">{tForm('archivedNotice')}</Alert>
          ) : null}
          {sensitivePending ? (
            <Alert variant="warning">{tDetail('sensitivePendingAuthor')}</Alert>
          ) : null}
        </div>

        <div className="mt-8">
          <ExperimentEditor
            locale={locale}
            experimentId={post.id}
            status={post.status}
            initial={{
              title: post.title,
              summary: experiment.summary ?? '',
              language: post.language,
              category: experiment.category ?? 'other',
              stage: experiment.stage ?? 'proposed',
              license: experiment.license ?? 'CC-BY-4.0',
              sensitive: Boolean(experiment.sensitive),
              tags,
              researchQuestion: experiment.research_question ?? '',
              hypothesis: experiment.hypothesis ?? '',
              methodology: experiment.methodology ?? '',
              models: experiment.models ?? [],
              datasets: experiment.datasets ?? [],
              metrics: experiment.metrics ?? [],
              results: experiment.results ?? '',
              conclusions: experiment.conclusions ?? '',
              limitations: experiment.limitations ?? '',
              futureDirections: experiment.future_directions ?? '',
              contributors: experiment.contributors ?? [],
              repositoryUrl: repository?.url ?? '',
              branch: repository?.branch ?? '',
              commitHash: repository?.commit_hash ?? '',
              installationMarkdown: repository?.installation_markdown ?? '',
            }}
          />
        </div>

        {post.status === 'published' ? (
          <section className="mt-8 rounded-lg border border-[#e5c9c4] bg-[#fdf7f5] p-5 sm:p-6">
            <h2 className="font-serif text-xl font-semibold tracking-tight text-foreground">
              {tForm('archiveTitle')}
            </h2>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
              {tForm('archiveDescription')}
            </p>
            <form
              action={archiveExperimentAction.bind(null, locale, post.id)}
              className="mt-4"
            >
              <ConfirmSubmitButton
                variant="dangerOutline"
                size="sm"
                message={tForm('archiveDescription')}
              >
                {tForm('archiveButton')}
              </ConfirmSubmitButton>
            </form>
          </section>
        ) : null}
      </div>
    </div>
  );
}
