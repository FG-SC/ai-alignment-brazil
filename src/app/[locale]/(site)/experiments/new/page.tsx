import {ArrowLeft} from 'lucide-react';
import type {Metadata} from 'next';
import {hasLocale} from 'next-intl';
import {getTranslations} from 'next-intl/server';
import {Link} from '@/i18n/navigation';
import {routing} from '@/i18n/routing';
import {requireProfile} from '@/lib/auth';
import {ExperimentEditor} from '@/components/experiment-editor';

export async function generateMetadata({
  params,
}: {
  params: Promise<{locale: string}>;
}): Promise<Metadata> {
  const {locale} = await params;
  const t = await getTranslations({locale, namespace: 'Experiments.form'});
  return {title: t('newTitle'), robots: {index: false, follow: false}};
}

export default async function NewExperimentPage({
  params,
}: {
  params: Promise<{locale: string}>;
}) {
  const {locale} = await params;
  if (!hasLocale(routing.locales, locale)) return null;

  await requireProfile(locale, '/experiments/new');
  const [tDetail, tForm] = await Promise.all([
    getTranslations({locale, namespace: 'Experiments.detail'}),
    getTranslations({locale, namespace: 'Experiments.form'}),
  ]);

  return (
    <div className="page-shell py-10 sm:py-14">
      <div className="mx-auto max-w-5xl">
        <Link
          href="/experiments"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft aria-hidden="true" className="h-4 w-4" />
          {tForm('backToList')}
        </Link>
        <div className="mt-6 max-w-2xl">
          <p className="eyebrow">{tDetail('eyebrow')}</p>
          <h1 className="mt-2 font-serif text-4xl font-semibold leading-tight tracking-[-0.025em] text-foreground sm:text-[2.7rem]">
            {tForm('newTitle')}
          </h1>
          <p className="mt-3 text-pretty text-sm leading-6 text-muted-foreground">
            {tForm('newDescription')}
          </p>
        </div>

        <div className="mt-8">
          <ExperimentEditor
            locale={locale}
            experimentId={null}
            status="new"
            initial={{
              title: '',
              summary: '',
              language: locale === 'en' ? 'en' : 'pt-BR',
              category: 'other',
              stage: 'proposed',
              license: 'CC-BY-4.0',
              sensitive: false,
              tags: [],
              researchQuestion: '',
              hypothesis: '',
              methodology: '',
              models: [],
              datasets: [],
              metrics: [],
              results: '',
              conclusions: '',
              limitations: '',
              futureDirections: '',
              contributors: [],
              repositoryUrl: '',
              branch: '',
              commitHash: '',
              installationMarkdown: '',
            }}
          />
        </div>
      </div>
    </div>
  );
}
