import {ArrowLeft} from 'lucide-react';
import type {Metadata} from 'next';
import {hasLocale} from 'next-intl';
import {getTranslations} from 'next-intl/server';
import {Link} from '@/i18n/navigation';
import {routing} from '@/i18n/routing';
import {requireProfile} from '@/lib/auth';
import {ArticleEditor, type ArticleEditorExperiment} from '@/components/article-editor';
import type {ContentLanguage} from '@/lib/types';

export async function generateMetadata({
  params,
}: {
  params: Promise<{locale: string}>;
}): Promise<Metadata> {
  const {locale} = await params;
  const t = await getTranslations({locale, namespace: 'Articles.form'});
  return {title: t('newTitle'), robots: {index: false, follow: false}};
}

export default async function NewArticlePage({
  params,
}: {
  params: Promise<{locale: string}>;
}) {
  const {locale} = await params;
  if (!hasLocale(routing.locales, locale)) return null;

  const context = await requireProfile(locale, '/articles/new');
  const [t, tForm, experimentsResult] = await Promise.all([
    getTranslations({locale, namespace: 'Articles.detail'}),
    getTranslations({locale, namespace: 'Articles.form'}),
    context.supabase
      .from('posts')
      .select('id, title, slug, status')
      .eq('kind', 'experiment')
      .eq('author_id', context.profile.id)
      .order('updated_at', {ascending: false}),
  ]);

  const experiments = (experimentsResult.data ??
    []) as ArticleEditorExperiment[];

  return (
    <div className="page-shell py-10 sm:py-14">
      <div className="mx-auto max-w-6xl">
        <Link
          href="/articles"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft aria-hidden="true" className="h-4 w-4" />
          {tForm('backToList')}
        </Link>
        <div className="mt-6 max-w-2xl">
          <p className="eyebrow">{t('eyebrow')}</p>
          <h1 className="mt-2 font-serif text-4xl font-semibold leading-tight tracking-[-0.025em] text-foreground sm:text-[2.7rem]">
            {tForm('newTitle')}
          </h1>
          <p className="mt-3 text-pretty text-sm leading-6 text-muted-foreground">
            {tForm('newDescription')}
          </p>
        </div>

        <div className="mt-8">
          <ArticleEditor
            locale={locale}
            articleId={null}
            status="new"
            initial={{
              title: '',
              subtitle: '',
              language: locale as ContentLanguage,
              license: 'CC-BY-4.0',
              cover_image_url: '',
              content_markdown: '',
              tags: [],
              experimentIds: [],
            }}
            experiments={experiments}
          />
        </div>
      </div>
    </div>
  );
}
