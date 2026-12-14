import {ArrowLeft} from 'lucide-react';
import type {Metadata} from 'next';
import {hasLocale} from 'next-intl';
import {getTranslations} from 'next-intl/server';
import {notFound} from 'next/navigation';
import {Link} from '@/i18n/navigation';
import {routing} from '@/i18n/routing';
import {archiveArticleAction} from '@/actions/articles';
import {requireProfile} from '@/lib/auth';
import {normalizeRelated} from '@/lib/post-cards';
import type {
  ContentLanguage,
  LicenseCode,
  PostStatus,
} from '@/lib/types';
import {Alert} from '@/components/ui/alert';
import {ConfirmSubmitButton} from '@/components/confirm-submit-button';
import {ArticleEditor, type ArticleEditorExperiment} from '@/components/article-editor';

interface RawArticleEditorRecord {
  id: string;
  slug: string;
  title: string;
  language: ContentLanguage;
  status: PostStatus;
  author_id: string;
  article:
    | {
        subtitle?: string | null;
        content_markdown?: string | null;
        cover_image_url?: string | null;
        license?: LicenseCode | null;
      }
    | Array<{
        subtitle?: string | null;
        content_markdown?: string | null;
        cover_image_url?: string | null;
        license?: LicenseCode | null;
      }>
    | null;
}

interface TagRow {
  tag: {name: string} | Array<{name: string}> | null;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{locale: string; slug: string}>;
}): Promise<Metadata> {
  const {locale} = await params;
  const t = await getTranslations({locale, namespace: 'Articles.form'});
  return {title: t('editTitle'), robots: {index: false, follow: false}};
}

export default async function EditArticlePage({
  params,
}: {
  params: Promise<{locale: string; slug: string}>;
}) {
  const {locale, slug} = await params;
  if (!hasLocale(routing.locales, locale)) return null;

  const context = await requireProfile(locale, {
    pathname: '/articles/[slug]/edit',
    params: {slug},
  });
  const supabase = context.supabase;

  const {data: rawPost, error: postError} = await supabase
    .from('posts')
    .select(
      `id, slug, title, language, status, author_id,
       article:articles!inner(subtitle, content_markdown, cover_image_url, license)`,
    )
    .eq('kind', 'article')
    .eq('slug', slug)
    .maybeSingle();

  if (postError || !rawPost) notFound();
  const post = rawPost as RawArticleEditorRecord;
  if (post.author_id !== context.profile.id) notFound();

  const article = normalizeRelated(post.article);
  if (!article) notFound();

  const [t, tForm, linkedResult, tagsResult, experimentsResult] = await Promise.all([
    getTranslations({locale, namespace: 'Articles.detail'}),
    getTranslations({locale, namespace: 'Articles.form'}),
    supabase
      .from('article_experiments')
      .select('experiment_id')
      .eq('article_id', post.id),
    supabase
      .from('post_tags')
      .select('tag:tags!post_tags_tag_id_fkey(name)')
      .eq('post_id', post.id),
    supabase
      .from('posts')
      .select('id, title, slug, status')
      .eq('kind', 'experiment')
      .eq('author_id', context.profile.id)
      .order('updated_at', {ascending: false}),
  ]);

  const experimentIds = ((linkedResult.data ?? []) as Array<{experiment_id: string}>).map(
    (row) => row.experiment_id,
  );
  const tags = ((tagsResult.data ?? []) as TagRow[])
    .map((row) => normalizeRelated(row.tag)?.name)
    .filter((name): name is string => Boolean(name));
  const experiments = (experimentsResult.data ??
    []) as ArticleEditorExperiment[];

  return (
    <div className="page-shell py-10 sm:py-14">
      <div className="mx-auto max-w-6xl">
        <Link
          href={{pathname: '/articles/[slug]', params: {slug: post.slug}}}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft aria-hidden="true" className="h-4 w-4" />
          {t('back')}
        </Link>
        <div className="mt-6 max-w-2xl">
          <p className="eyebrow">{t('eyebrow')}</p>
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
        </div>

        <div className="mt-8">
          <ArticleEditor
            locale={locale}
            articleId={post.id}
            status={post.status}
            initial={{
              title: post.title,
              subtitle: article.subtitle ?? '',
              language: post.language,
              license: article.license ?? 'CC-BY-4.0',
              cover_image_url: article.cover_image_url ?? '',
              content_markdown: article.content_markdown ?? '',
              tags,
              experimentIds,
            }}
            experiments={experiments}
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
              action={archiveArticleAction.bind(null, locale, post.id)}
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
