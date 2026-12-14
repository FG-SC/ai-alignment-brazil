'use client';

import {useTranslations} from 'next-intl';
import {saveExperimentAction} from '@/actions/experiments';
import {initialActionState} from '@/lib/action-state';
import {useServerActionForm} from '@/lib/use-server-action-form';
import {
  EXPERIMENT_STAGES,
  LANGUAGES,
  LICENSE_LABEL_KEYS,
  LICENSES,
  RESEARCH_CATEGORIES,
  type ContentLanguage,
  type ExperimentStage,
  type LicenseCode,
  type PostStatus,
  type ResearchCategory,
} from '@/lib/types';
import {Alert} from '@/components/ui/alert';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {Label} from '@/components/ui/label';
import {Textarea} from '@/components/ui/textarea';
import {MarkdownEditor} from '@/components/markdown-editor';
import {FieldError} from '@/components/auth/field-error';

export interface ExperimentEditorInitial {
  title: string;
  summary: string;
  language: ContentLanguage;
  category: ResearchCategory;
  stage: ExperimentStage;
  license: LicenseCode;
  sensitive: boolean;
  tags: string[];
  researchQuestion: string;
  hypothesis: string;
  methodology: string;
  models: string[];
  datasets: string[];
  metrics: string[];
  results: string;
  conclusions: string;
  limitations: string;
  futureDirections: string;
  contributors: string[];
  repositoryUrl: string;
  branch: string;
  commitHash: string;
  installationMarkdown: string;
}

const selectClass =
  'mt-2 h-10 w-full rounded-md border border-input bg-card px-3 pr-8 text-sm text-foreground focus-visible:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/25';

export function ExperimentEditor({
  locale,
  experimentId,
  status,
  initial,
}: {
  locale: string;
  experimentId: string | null;
  status: 'new' | PostStatus;
  initial: ExperimentEditorInitial;
}) {
  const t = useTranslations('Experiments.form');
  const tDetail = useTranslations('Experiments.detail');
  const tCommon = useTranslations('Common');
  const tLanguages = useTranslations('LanguageNames');
  const tLicenses = useTranslations('Licenses');
  const tCategories = useTranslations('Categories');
  const tStages = useTranslations('Stages');
  const {state, pending, handleSubmit} = useServerActionForm(
    saveExperimentAction.bind(null, locale, experimentId),
    initialActionState,
  );
  const errors = state.fieldErrors ?? {};
  const published = status === 'published';

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-6">
      {state.error ? <Alert variant="danger">{state.error}</Alert> : null}

      <Alert variant="info">{t('publishRequirement')}</Alert>

      <section className="rounded-lg border border-border bg-card p-5 sm:p-6">
        <h2 className="font-serif text-[1.55rem] font-semibold tracking-tight text-foreground">
          {t('sections.basics')}
        </h2>
        <div className="mt-5 space-y-5">
          <div>
            <Label htmlFor="experiment-title">{t('title')}</Label>
            <Input
              id="experiment-title"
              name="title"
              defaultValue={initial.title}
              maxLength={200}
              required
              className="mt-2 font-serif text-lg"
              aria-invalid={errors.title ? true : undefined}
              aria-describedby={errors.title ? 'experiment-title-error' : undefined}
            />
            <FieldError id="experiment-title-error" message={errors.title} />
          </div>

          <div>
            <Label htmlFor="experiment-summary">{t('summary')}</Label>
            <Textarea
              id="experiment-summary"
              name="summary"
              defaultValue={initial.summary}
              rows={3}
              maxLength={600}
              className="mt-2"
              aria-invalid={errors.summary ? true : undefined}
              aria-describedby={
                errors.summary ? 'experiment-summary-error' : 'experiment-summary-hint'
              }
            />
            {errors.summary ? (
              <FieldError id="experiment-summary-error" message={errors.summary} />
            ) : (
              <p
                id="experiment-summary-hint"
                className="mt-1.5 text-xs leading-5 text-muted-foreground"
              >
                {t('summaryHint')}
              </p>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <Label htmlFor="experiment-language">{t('language')}</Label>
              <select
                id="experiment-language"
                name="language"
                defaultValue={initial.language}
                className={selectClass}
              >
                {LANGUAGES.map((language) => (
                  <option key={language} value={language}>
                    {tLanguages(language)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <Label htmlFor="experiment-category">{t('category')}</Label>
              <select
                id="experiment-category"
                name="category"
                defaultValue={initial.category}
                className={selectClass}
              >
                {RESEARCH_CATEGORIES.map((category) => (
                  <option key={category} value={category}>
                    {tCategories(`${category}.name`)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <Label htmlFor="experiment-stage">{t('stage')}</Label>
              <select
                id="experiment-stage"
                name="stage"
                defaultValue={initial.stage}
                className={selectClass}
              >
                {EXPERIMENT_STAGES.map((stage) => (
                  <option key={stage} value={stage}>
                    {tStages(stage)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <Label htmlFor="experiment-license">{t('license')}</Label>
              <select
                id="experiment-license"
                name="license"
                defaultValue={initial.license}
                className={selectClass}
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
            <Label htmlFor="experiment-tags">{t('tags')}</Label>
            <Input
              id="experiment-tags"
              name="tags"
              defaultValue={initial.tags.join(', ')}
              className="mt-2"
              aria-invalid={errors.tags ? true : undefined}
              aria-describedby={
                errors.tags ? 'experiment-tags-error' : 'experiment-tags-hint'
              }
            />
            {errors.tags ? (
              <FieldError id="experiment-tags-error" message={errors.tags} />
            ) : (
              <p
                id="experiment-tags-hint"
                className="mt-1.5 text-xs leading-5 text-muted-foreground"
              >
                {t('tagsHint')}
              </p>
            )}
          </div>

          <label className="flex cursor-pointer items-start gap-3 rounded-md border border-border bg-background p-3.5">
            <input
              type="checkbox"
              name="sensitive"
              defaultChecked={initial.sensitive}
              className="mt-0.5 h-4 w-4 accent-primary"
            />
            <span>
              <span className="block text-sm font-medium leading-5 text-foreground">
                {t('sensitiveLabel')}
              </span>
              <span className="mt-1 block text-xs leading-5 text-muted-foreground">
                {t('sensitiveHint')}
              </span>
            </span>
          </label>
        </div>
      </section>

      <section className="rounded-lg border border-border bg-card p-5 sm:p-6">
        <h2 className="font-serif text-[1.55rem] font-semibold tracking-tight text-foreground">
          {t('sections.research')}
        </h2>
        <div className="mt-5 space-y-5">
          <div>
            <Label htmlFor="experiment-question">{t('researchQuestion')}</Label>
            <Textarea
              id="experiment-question"
              name="research_question"
              defaultValue={initial.researchQuestion}
              rows={3}
              className="mt-2"
              aria-invalid={errors.research_question ? true : undefined}
              aria-describedby={
                errors.research_question ? 'experiment-question-error' : undefined
              }
            />
            <FieldError
              id="experiment-question-error"
              message={errors.research_question}
            />
          </div>
          <div>
            <Label htmlFor="experiment-hypothesis">{t('hypothesis')}</Label>
            <Textarea
              id="experiment-hypothesis"
              name="hypothesis"
              defaultValue={initial.hypothesis}
              rows={4}
              className="mt-2"
              aria-invalid={errors.hypothesis ? true : undefined}
              aria-describedby={
                errors.hypothesis ? 'experiment-hypothesis-error' : undefined
              }
            />
            <FieldError
              id="experiment-hypothesis-error"
              message={errors.hypothesis}
            />
          </div>
        </div>
      </section>

      <section className="rounded-lg border border-border bg-card p-5 sm:p-6">
        <h2 className="font-serif text-[1.55rem] font-semibold tracking-tight text-foreground">
          {t('sections.method')}
        </h2>
        <div className="mt-5 space-y-5">
          <div>
            <Label htmlFor="experiment-methodology">{t('methodology')}</Label>
            <MarkdownEditor
              id="experiment-methodology"
              name="methodology"
              defaultValue={initial.methodology}
              rows={8}
              className="mt-2"
            />
            <FieldError
              id="experiment-methodology-error"
              message={errors.methodology}
            />
          </div>

          <div className="grid gap-4 md:grid-cols-3">
            <div>
              <Label htmlFor="experiment-models">{t('models')}</Label>
              <Input
                id="experiment-models"
                name="models"
                defaultValue={initial.models.join(', ')}
                className="mt-2"
              />
              <p className="mt-1.5 text-xs leading-5 text-muted-foreground">
                {t('modelsHint')}
              </p>
            </div>
            <div>
              <Label htmlFor="experiment-datasets">{t('datasets')}</Label>
              <Input
                id="experiment-datasets"
                name="datasets"
                defaultValue={initial.datasets.join(', ')}
                className="mt-2"
              />
              <p className="mt-1.5 text-xs leading-5 text-muted-foreground">
                {t('datasetsHint')}
              </p>
            </div>
            <div>
              <Label htmlFor="experiment-metrics">{t('metrics')}</Label>
              <Input
                id="experiment-metrics"
                name="metrics"
                defaultValue={initial.metrics.join(', ')}
                className="mt-2"
              />
              <p className="mt-1.5 text-xs leading-5 text-muted-foreground">
                {t('metricsHint')}
              </p>
            </div>
          </div>

          <div>
            <Label htmlFor="experiment-results">{t('results')}</Label>
            <MarkdownEditor
              id="experiment-results"
              name="results"
              defaultValue={initial.results}
              rows={7}
              className="mt-2"
            />
            <FieldError id="experiment-results-error" message={errors.results} />
          </div>

          <div>
            <Label htmlFor="experiment-conclusions">{t('conclusions')}</Label>
            <MarkdownEditor
              id="experiment-conclusions"
              name="conclusions"
              defaultValue={initial.conclusions}
              rows={5}
              className="mt-2"
            />
            <FieldError
              id="experiment-conclusions-error"
              message={errors.conclusions}
            />
          </div>

          <div>
            <Label htmlFor="experiment-limitations">{t('limitations')}</Label>
            <MarkdownEditor
              id="experiment-limitations"
              name="limitations"
              defaultValue={initial.limitations}
              rows={5}
              className="mt-2"
            />
            <FieldError
              id="experiment-limitations-error"
              message={errors.limitations}
            />
          </div>

          <div>
            <Label htmlFor="experiment-future">{t('futureDirections')}</Label>
            <MarkdownEditor
              id="experiment-future"
              name="future_directions"
              defaultValue={initial.futureDirections}
              rows={5}
              className="mt-2"
            />
            <FieldError
              id="experiment-future-error"
              message={errors.future_directions}
            />
          </div>
        </div>
      </section>

      <section className="rounded-lg border border-border bg-card p-5 sm:p-6">
        <h2 className="font-serif text-[1.55rem] font-semibold tracking-tight text-foreground">
          {t('sections.repository')}
        </h2>
        <div className="mt-5 space-y-5">
          <div>
            <Label htmlFor="experiment-repo">{t('repositoryUrl')}</Label>
            <Input
              id="experiment-repo"
              name="repository_url"
              type="url"
              inputMode="url"
              defaultValue={initial.repositoryUrl}
              placeholder="https://github.com/proprietario/repositorio"
              className="mt-2 font-mono text-xs"
              aria-invalid={errors.repository_url ? true : undefined}
              aria-describedby={
                errors.repository_url
                  ? 'experiment-repo-error'
                  : 'experiment-repo-hint'
              }
            />
            {errors.repository_url ? (
              <FieldError
                id="experiment-repo-error"
                message={errors.repository_url}
              />
            ) : (
              <p
                id="experiment-repo-hint"
                className="mt-1.5 text-xs leading-5 text-muted-foreground"
              >
                {t('repositoryUrlHint')}
              </p>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="experiment-branch">{t('branch')}</Label>
              <Input
                id="experiment-branch"
                name="branch"
                defaultValue={initial.branch}
                placeholder="main"
                className="mt-2 font-mono text-xs"
                aria-invalid={errors.branch ? true : undefined}
                aria-describedby={
                  errors.branch ? 'experiment-branch-error' : 'experiment-branch-hint'
                }
              />
              {errors.branch ? (
                <FieldError id="experiment-branch-error" message={errors.branch} />
              ) : (
                <p
                  id="experiment-branch-hint"
                  className="mt-1.5 text-xs leading-5 text-muted-foreground"
                >
                  {t('branchHint')}
                </p>
              )}
            </div>
            <div>
              <Label htmlFor="experiment-commit">{t('commitHash')}</Label>
              <Input
                id="experiment-commit"
                name="commit_hash"
                defaultValue={initial.commitHash}
                className="mt-2 font-mono text-xs"
                aria-invalid={errors.commit_hash ? true : undefined}
                aria-describedby={
                  errors.commit_hash
                    ? 'experiment-commit-error'
                    : 'experiment-commit-hint'
                }
              />
              {errors.commit_hash ? (
                <FieldError
                  id="experiment-commit-error"
                  message={errors.commit_hash}
                />
              ) : (
                <p
                  id="experiment-commit-hint"
                  className="mt-1.5 text-xs leading-5 text-muted-foreground"
                >
                  {t('commitHashHint')}
                </p>
              )}
            </div>
          </div>

          <div>
            <Label htmlFor="experiment-installation">{t('installation')}</Label>
            <MarkdownEditor
              id="experiment-installation"
              name="installation_markdown"
              defaultValue={initial.installationMarkdown}
              rows={6}
              className="mt-2"
            />
            <p className="mt-1.5 text-xs leading-5 text-muted-foreground">
              {t('installationHint')}
            </p>
          </div>

          <div className="rounded-md border border-dashed border-[#d3ccbe] bg-[#faf8f3] px-3.5 py-3 text-xs leading-5 text-muted-foreground">
            {t('repositoryMetadataNote')}
          </div>
        </div>
      </section>

      <section className="rounded-lg border border-border bg-card p-5 sm:p-6">
        <h2 className="font-serif text-[1.55rem] font-semibold tracking-tight text-foreground">
          {t('sections.metadata')}
        </h2>
        <div className="mt-5">
          <Label htmlFor="experiment-contributors">{t('contributors')}</Label>
          <Input
            id="experiment-contributors"
            name="contributors"
            defaultValue={initial.contributors.join(', ')}
            className="mt-2"
          />
          <p className="mt-1.5 text-xs leading-5 text-muted-foreground">
            {t('contributorsHint')}
          </p>
        </div>
        <p className="mt-4 text-xs leading-5 text-muted-foreground">
          {tDetail('versioningNote')}
        </p>
      </section>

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
