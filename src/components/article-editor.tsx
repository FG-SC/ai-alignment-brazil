'use client';

import {useTranslations} from 'next-intl';
import {saveArticleAction} from '@/actions/articles';
import {initialActionState} from '@/lib/action-state';
import {useServerActionForm} from '@/lib/use-server-action-form';
import {
  LANGUAGES,
  LICENSE_LABEL_KEYS,
  LICENSES,
  type ContentLanguage,
  type LicenseCode,
  type PostStatus,
} from '@/lib/types';
import {Alert} from '@/components/ui/alert';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {Label} from '@/components/ui/label';
import {MarkdownEditor} from '@/components/markdown-editor';
import {FieldError} from '@/components/auth/field-error';

export interface ArticleEditorExperiment {
  id: string;
  title: string;
  slug: string;
  status: PostStatus;
}

export function ArticleEditor({
  locale,
  articleId,
  status,
  initial,
  experiments,
}: {
  locale: string;
  articleId: string | null;
  status: 'new' | PostStatus;
  initial: {
    title: string;
    subtitle: string;
    language: ContentLanguage;
    license: LicenseCode;
    cover_image_url: string;
    content_markdown: string;
    tags: string[];
    experimentIds: string[];
  };
  experiments: ArticleEditorExperiment[];
}) {
  const t = useTranslations('Articles.form');
  const tCommon = useTranslations('Common');
  const tLanguages = useTranslations('LanguageNames');
  const tLicenses = useTranslations('Licenses');
  const tStatuses = useTranslations('Statuses');
  const {state, pending, handleSubmit} = useServerActionForm(
    saveArticleAction.bind(null, locale, articleId),
    initialActionState,
  );
  const errors = state.fieldErrors ?? {};
  const published = status === 'published';

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-6">
      {state.error ? <Alert variant="danger">{state.error}</Alert> : null}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="space-y-5 rounded-lg border border-border bg-card p-5 sm:p-6">
          <div>
            <Label htmlFor="article-title">{t('title')}</Label>
            <Input
              id="article-title"
              name="title"
              defaultValue={initial.title}
              maxLength={200}
              required
              className="mt-2 font-serif text-lg"
              aria-invalid={errors.title ? true : undefined}
              aria-describedby={errors.title ? 'article-title-error' : undefined}
            />
            <FieldError id="article-title-error" message={errors.title} />
          </div>

          <div>
            <Label htmlFor="article-subtitle">{t('subtitle')}</Label>
            <Input
              id="article-subtitle"
              name="subtitle"
              defaultValue={initial.subtitle}
              maxLength={300}
              className="mt-2"
              aria-invalid={errors.subtitle ? true : undefined}
              aria-describedby={
                errors.subtitle ? 'article-subtitle-error' : undefined
              }
            />
            <FieldError id="article-subtitle-error" message={errors.subtitle} />
          </div>

          <div>
            <Label htmlFor="article-content">{t('content')}</Label>
            <p className="mt-1 text-xs leading-5 text-muted-foreground">
              {t('contentHint')}
            </p>
            <MarkdownEditor
              id="article-content"
              name="content_markdown"
              defaultValue={initial.content_markdown}
              rows={18}
              className="mt-2.5"
            />
            <FieldError
              id="article-content-error"
              message={errors.content_markdown}
            />
          </div>
        </div>

        <aside className="h-fit space-y-5 rounded-lg border border-border bg-card p-5 sm:p-6">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label htmlFor="article-language">{t('language')}</Label>
              <select
                id="article-language"
                name="language"
                defaultValue={initial.language}
                className="mt-2 h-10 w-full rounded-md border border-input bg-card px-3 pr-8 text-sm text-foreground focus-visible:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/25"
              >
                {LANGUAGES.map((language) => (
                  <option key={language} value={language}>
                    {tLanguages(language)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <Label htmlFor="article-license">{t('license')}</Label>
              <select
                id="article-license"
                name="license"
                defaultValue={initial.license}
                className="mt-2 h-10 w-full rounded-md border border-input bg-card px-3 pr-8 text-sm text-foreground focus-visible:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/25"
              >
                {LICENSES.map((license) => (
                  <option key={license} value={license}>
                    {tLicenses(LICENSE_LABEL_KEYS[license])}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <Label htmlFor="article-cover">{t('coverImageUrl')}</Label>
            <Input
              id="article-cover"
              name="cover_image_url"
              type="url"
              inputMode="url"
              defaultValue={initial.cover_image_url}
              placeholder="https://…"
              className="mt-2"
              aria-invalid={errors.cover_image_url ? true : undefined}
              aria-describedby={
                errors.cover_image_url
                  ? 'article-cover-error'
                  : 'article-cover-hint'
              }
            />
            {errors.cover_image_url ? (
              <FieldError id="article-cover-error" message={errors.cover_image_url} />
            ) : (
              <p
                id="article-cover-hint"
                className="mt-1.5 text-xs leading-5 text-muted-foreground"
              >
                {t('coverImageHint')}
              </p>
            )}
          </div>

          <div>
            <Label htmlFor="article-tags">{t('tags')}</Label>
            <Input
              id="article-tags"
              name="tags"
              defaultValue={initial.tags.join(', ')}
              className="mt-2"
              aria-invalid={errors.tags ? true : undefined}
              aria-describedby={
                errors.tags ? 'article-tags-error' : 'article-tags-hint'
              }
            />
            {errors.tags ? (
              <FieldError id="article-tags-error" message={errors.tags} />
            ) : (
              <p
                id="article-tags-hint"
                className="mt-1.5 text-xs leading-5 text-muted-foreground"
              >
                {t('tagsHint')}
              </p>
            )}
          </div>

          <div>
            <p className="text-sm font-medium leading-none text-foreground">
              {t('linkedExperiments')}
            </p>
            <p className="mt-1.5 text-xs leading-5 text-muted-foreground">
              {t('linkedExperimentsHint')}
            </p>
            {experiments.length > 0 ? (
              <div className="mt-3 max-h-56 space-y-2 overflow-y-auto rounded-md border border-border bg-background p-2.5">
                {experiments.map((experiment) => (
                  <label
                    key={experiment.id}
                    className="flex cursor-pointer items-start gap-2.5 rounded-sm p-1.5 text-sm leading-5 hover:bg-muted"
                  >
                    <input
                      type="checkbox"
                      name="experiment_ids"
                      value={experiment.id}
                      defaultChecked={initial.experimentIds.includes(experiment.id)}
                      className="mt-0.5 h-4 w-4 accent-primary"
                    />
                    <span className="min-w-0">
                      <span className="block text-secondary-foreground">
                        {experiment.title}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {tStatuses(experiment.status)}
                      </span>
                    </span>
                  </label>
                ))}
              </div>
            ) : (
              <p className="mt-3 text-xs leading-5 text-muted-foreground">
                {t('noExperiments')}
              </p>
            )}
            <FieldError
              id="article-experiments-error"
              message={errors.experiment_ids}
            />
          </div>
        </aside>
      </div>

      <div className="flex flex-col-reverse gap-2 border-t border-border pt-5 sm:flex-row-reverse sm:items-center">
        <Button
          type="submit"
          name="intent"
          value="publish"
          size="lg"
          disabled={pending}
        >
          {pending
            ? tCommon('saving')
            : published
              ? t('update')
              : t('publish')}
        </Button>
        {!published ? (
          <Button
            type="submit"
            name="intent"
            value="draft"
            variant="outline"
            size="lg"
            disabled={pending}
          >
            {t('saveDraft')}
          </Button>
        ) : null}
      </div>
    </form>
  );
}
