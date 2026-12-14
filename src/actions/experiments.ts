'use server';

import {getTranslations} from 'next-intl/server';
import {revalidatePath} from 'next/cache';
import {redirect} from 'next/navigation';
import {getPathname} from '@/i18n/navigation';
import {routing, type AppLocale} from '@/i18n/routing';
import type {ActionState} from '@/lib/action-state';
import {getSessionContext} from '@/lib/auth';
import {
  fetchGitHubRepositoryMetadata,
  resolveGitHubBranchCommit,
  type GitHubRepositoryMetadata,
} from '@/lib/github-server';
import {
  isValidBranchName,
  normalizeCommitHash,
  parseGitHubRepositoryUrl,
} from '@/lib/github';
import {MAX_TAGS_PER_POST, REPOSITORY_CACHE_HOURS} from '@/lib/site';
import {cleanTags, splitListInput} from '@/lib/slug';
import {
  experimentBaseSchema,
  experimentPublishSchema,
  fieldErrorsFromZod,
  validateStringList,
} from '@/lib/validation';

interface ExistingExperiment {
  id: string;
  slug: string;
  author_id: string;
  status: 'draft' | 'published' | 'archived';
}

interface ExistingRepository {
  url: string;
  branch: string | null;
  commit_hash: string | null;
  description: string | null;
  language: string | null;
  stars: number | null;
  license: string | null;
  repo_updated_at: string | null;
  fetched_at: string | null;
}

function resolveLocale(locale: string): AppLocale {
  return routing.locales.includes(locale as AppLocale)
    ? (locale as AppLocale)
    : routing.defaultLocale;
}

export async function saveExperimentAction(
  locale: string,
  experimentId: string | null,
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const safeLocale = resolveLocale(locale);
  const [tErrors, tValidation] = await Promise.all([
    getTranslations({locale: safeLocale, namespace: 'Errors'}),
    getTranslations({locale: safeLocale, namespace: 'Validation'}),
  ]);

  const intent = formData.get('intent') === 'publish' ? 'publish' : 'draft';
  const raw = {
    title: String(formData.get('title') ?? ''),
    summary: String(formData.get('summary') ?? ''),
    language: String(formData.get('language') ?? ''),
    category: String(formData.get('category') ?? ''),
    stage: String(formData.get('stage') ?? ''),
    license: String(formData.get('license') ?? ''),
    research_question: String(formData.get('research_question') ?? ''),
    hypothesis: String(formData.get('hypothesis') ?? ''),
    methodology: String(formData.get('methodology') ?? ''),
    results: String(formData.get('results') ?? ''),
    conclusions: String(formData.get('conclusions') ?? ''),
    limitations: String(formData.get('limitations') ?? ''),
    future_directions: String(formData.get('future_directions') ?? ''),
    installation_markdown: String(formData.get('installation_markdown') ?? ''),
    branch: String(formData.get('branch') ?? ''),
    commit_hash: String(formData.get('commit_hash') ?? ''),
    repository_url: String(formData.get('repository_url') ?? ''),
  };

  const schema = intent === 'publish' ? experimentPublishSchema : experimentBaseSchema;
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false,
      error: tErrors('invalidFields'),
      fieldErrors: fieldErrorsFromZod(parsed.error, (key) => tValidation(key)),
    };
  }

  const tags = cleanTags(String(formData.get('tags') ?? ''));
  if (tags.length > MAX_TAGS_PER_POST) {
    return {ok: false, fieldErrors: {tags: tValidation('tagsMax')}};
  }
  if (tags.some((tag) => tag.name.length > 40)) {
    return {ok: false, fieldErrors: {tags: tValidation('tagNameMax')}};
  }

  const modelsResult = validateStringList(
    splitListInput(String(formData.get('models') ?? '')),
    {
      maxItems: 50,
      maxItemLength: 120,
      tooManyKey: 'listTooLong',
      tooLongKey: 'listItemMax',
      translate: (key) => tValidation(key),
    },
  );
  const datasetsResult = validateStringList(
    splitListInput(String(formData.get('datasets') ?? '')),
    {
      maxItems: 50,
      maxItemLength: 120,
      tooManyKey: 'listTooLong',
      tooLongKey: 'listItemMax',
      translate: (key) => tValidation(key),
    },
  );
  const metricsResult = validateStringList(
    splitListInput(String(formData.get('metrics') ?? '')),
    {
      maxItems: 50,
      maxItemLength: 120,
      tooManyKey: 'listTooLong',
      tooLongKey: 'listItemMax',
      translate: (key) => tValidation(key),
    },
  );
  const contributorsResult = validateStringList(
    splitListInput(String(formData.get('contributors') ?? '')),
    {
      maxItems: 30,
      maxItemLength: 120,
      tooManyKey: 'contributorsTooMany',
      tooLongKey: 'listItemMax',
      translate: (key) => tValidation(key),
    },
  );
  for (const result of [
    modelsResult,
    datasetsResult,
    metricsResult,
    contributorsResult,
  ]) {
    if ('error' in result) {
      return {ok: false, error: result.error};
    }
  }
  const models = 'items' in modelsResult ? modelsResult.items : [];
  const datasets = 'items' in datasetsResult ? datasetsResult.items : [];
  const metrics = 'items' in metricsResult ? metricsResult.items : [];
  const contributors =
    'items' in contributorsResult ? contributorsResult.items : [];

  const parsedRepository = parsed.data.repository_url
    ? parseGitHubRepositoryUrl(parsed.data.repository_url)
    : null;
  if (parsed.data.repository_url && !parsedRepository) {
    return {
      ok: false,
      fieldErrors: {repository_url: tValidation('repoUrlInvalid')},
    };
  }

  const requestedBranch = parsed.data.branch.trim() || null;
  if (requestedBranch && !isValidBranchName(requestedBranch)) {
    return {ok: false, fieldErrors: {branch: tValidation('branchInvalid')}};
  }

  let requestedCommit: string | null = null;
  if (parsed.data.commit_hash.trim()) {
    requestedCommit = normalizeCommitHash(parsed.data.commit_hash);
    if (!requestedCommit) {
      return {ok: false, fieldErrors: {commit_hash: tValidation('commitInvalid')}};
    }
  }

  const sensitive = formData.get('sensitive') === 'on';
  const {supabase, profile} = await getSessionContext();
  if (!profile) return {ok: false, error: tErrors('authRequired')};

  let existing: ExistingExperiment | null = null;
  let existingRepository: ExistingRepository | null = null;

  if (experimentId) {
    const {data} = await supabase
      .from('posts')
      .select('id, slug, author_id, status')
      .eq('id', experimentId)
      .eq('kind', 'experiment')
      .maybeSingle();
    if (!data) return {ok: false, error: tErrors('notFound')};
    if (data.author_id !== profile.id) {
      return {ok: false, error: tErrors('notAuthorized')};
    }
    existing = data as ExistingExperiment;

    const {data: repoData} = await supabase
      .from('experiment_repositories')
      .select(
        'url, branch, commit_hash, description, language, stars, license, repo_updated_at, fetched_at',
      )
      .eq('experiment_id', experimentId)
      .maybeSingle();
    existingRepository = (repoData as ExistingRepository | null) ?? null;
  }

  // Resolve repository metadata and pinned commit before writing anything.
  let repositoryPayload: {
    url: string;
    owner: string;
    repo: string;
    branch: string | null;
    commit: string | null;
    installation_markdown: string;
    description: string | null;
    language: string | null;
    stars: number | null;
    license: string | null;
    repo_updated_at: string | null;
    fetched_at: string | null;
  } | null = null;

  if (parsedRepository) {
    const now = new Date();
    let metadata: GitHubRepositoryMetadata | null = null;
    let fetchedAt: string | null = null;
    let branch = requestedBranch;
    if (!branch && existingRepository?.url === parsedRepository.url) {
      branch = existingRepository.branch;
    }

    const cacheValid = Boolean(
      existingRepository &&
        existingRepository.url === parsedRepository.url &&
        existingRepository.fetched_at &&
        now.getTime() - new Date(existingRepository.fetched_at).getTime() <
          REPOSITORY_CACHE_HOURS * 60 * 60 * 1000,
    );

    const metadataFromExisting = (): GitHubRepositoryMetadata => ({
      description: existingRepository?.description ?? null,
      language: existingRepository?.language ?? null,
      stars: existingRepository?.stars ?? null,
      license: existingRepository?.license ?? null,
      repoUpdatedAt: existingRepository?.repo_updated_at ?? null,
      defaultBranch: null,
    });

    if (cacheValid && existingRepository) {
      metadata = metadataFromExisting();
      fetchedAt = existingRepository.fetched_at;
    } else {
      const fetched = await fetchGitHubRepositoryMetadata(
        parsedRepository.owner,
        parsedRepository.repo,
      );
      if (fetched.metadata) {
        metadata = fetched.metadata;
        fetchedAt = now.toISOString();
        if (!branch) {
          branch = fetched.metadata.defaultBranch;
        }
      } else if (
        existingRepository &&
        existingRepository.url === parsedRepository.url
      ) {
        metadata = metadataFromExisting();
        fetchedAt = existingRepository.fetched_at;
      }
    }

    let commit = requestedCommit;
    if (!commit && branch) {
      const resolved = await resolveGitHubBranchCommit(
        parsedRepository.owner,
        parsedRepository.repo,
        branch,
      );
      commit = resolved.commit;
    }
    if (
      !commit &&
      existingRepository &&
      existingRepository.url === parsedRepository.url &&
      existingRepository.commit_hash &&
      (!requestedBranch || requestedBranch === existingRepository.branch)
    ) {
      commit = existingRepository.commit_hash;
    }

    if (intent === 'publish' && !commit) {
      return {
        ok: false,
        fieldErrors: {commit_hash: tValidation('commitRequired')},
      };
    }

    repositoryPayload = {
      url: parsedRepository.url,
      owner: parsedRepository.owner,
      repo: parsedRepository.repo,
      branch: branch || null,
      commit,
      installation_markdown: parsed.data.installation_markdown,
      description: metadata?.description ?? null,
      language: metadata?.language ?? null,
      stars: metadata?.stars ?? null,
      license: metadata?.license ?? null,
      repo_updated_at: metadata?.repoUpdatedAt ?? null,
      fetched_at: fetchedAt,
    };
  }

  let postId: string;
  let slug: string;

  if (existing) {
    postId = existing.id;
    slug = existing.slug;
    const {error} = await supabase
      .from('posts')
      .update({
        title: parsed.data.title,
        language: parsed.data.language,
      })
      .eq('id', postId);
    if (error) return {ok: false, error: tErrors('experimentSaveFailed')};
  } else {
    const {data: allocated, error: slugError} = await supabase.rpc(
      'generate_post_slug',
      {p_kind: 'experiment', p_title: parsed.data.title},
    );
    if (slugError || typeof allocated !== 'string') {
      return {ok: false, error: tErrors('slugFailed')};
    }
    slug = allocated;

    const {error: postError} = await supabase
      .from('posts')
      .insert({
        kind: 'experiment',
        author_id: profile.id,
        slug,
        title: parsed.data.title,
        language: parsed.data.language,
        status: 'draft',
      });
    if (postError) {
      console.error('Experiment post insert failed:', postError);
      return {ok: false, error: tErrors('experimentSaveFailed')};
    }

    const {data: inserted, error: insertedError} = await supabase
      .from('posts')
      .select('id')
      .eq('kind', 'experiment')
      .eq('slug', slug)
      .single();
    if (insertedError || !inserted) {
      console.error('Experiment post lookup failed:', insertedError);
      return {ok: false, error: tErrors('experimentSaveFailed')};
    }
    postId = inserted.id;
  }

  const experimentPayload = {
    summary: parsed.data.summary,
    research_question: parsed.data.research_question,
    hypothesis: parsed.data.hypothesis,
    category: parsed.data.category,
    stage: parsed.data.stage,
    methodology: parsed.data.methodology,
    models,
    datasets,
    metrics,
    results: parsed.data.results,
    conclusions: parsed.data.conclusions,
    limitations: parsed.data.limitations,
    future_directions: parsed.data.future_directions,
    contributors,
    license: parsed.data.license,
    sensitive,
  };

  const {error: experimentError} = existing
    ? await supabase
        .from('experiments')
        .update(experimentPayload)
        .eq('post_id', postId)
    : await supabase.from('experiments').insert({
        post_id: postId,
        ...experimentPayload,
      });
  if (experimentError) {
    return {ok: false, error: tErrors('experimentSaveFailed')};
  }

  if (repositoryPayload) {
    const {experiment_id: _ignored, ...repoFields} = {
      experiment_id: postId,
      url: repositoryPayload.url,
      owner: repositoryPayload.owner,
      repo_name: repositoryPayload.repo,
      branch: repositoryPayload.branch,
      commit_hash: repositoryPayload.commit,
      installation_markdown: repositoryPayload.installation_markdown,
      description: repositoryPayload.description,
      language: repositoryPayload.language,
      stars: repositoryPayload.stars,
      license: repositoryPayload.license,
      repo_updated_at: repositoryPayload.repo_updated_at,
      fetched_at: repositoryPayload.fetched_at,
    };
    void _ignored;

    if (existingRepository) {
      const {error} = await supabase
        .from('experiment_repositories')
        .update(repoFields)
        .eq('experiment_id', postId);
      if (error) return {ok: false, error: tErrors('experimentSaveFailed')};
    } else {
      const {error} = await supabase.from('experiment_repositories').insert({
        experiment_id: postId,
        ...repoFields,
      });
      if (error) return {ok: false, error: tErrors('experimentSaveFailed')};
    }
  } else if (existingRepository) {
    const {error} = await supabase
      .from('experiment_repositories')
      .delete()
      .eq('experiment_id', postId);
    if (error) return {ok: false, error: tErrors('experimentSaveFailed')};
  }

  if (tags.length > 0) {
    const {error: tagError} = await supabase
      .from('tags')
      .upsert(tags, {onConflict: 'slug', ignoreDuplicates: true});
    if (tagError) return {ok: false, error: tErrors('experimentSaveFailed')};
  }

  const {error: deleteTagsError} = await supabase
    .from('post_tags')
    .delete()
    .eq('post_id', postId);
  if (deleteTagsError) {
    return {ok: false, error: tErrors('experimentSaveFailed')};
  }

  if (tags.length > 0) {
    const {data: tagRows, error: tagFetchError} = await supabase
      .from('tags')
      .select('id, slug')
      .in(
        'slug',
        tags.map((tag) => tag.slug),
      );
    if (tagFetchError || !tagRows) {
      return {ok: false, error: tErrors('experimentSaveFailed')};
    }
    const idsBySlug = new Map(
      (tagRows as Array<{id: string; slug: string}>).map((row) => [row.slug, row.id]),
    );
    const tagLinks = tags
      .map((tag) => {
        const tagId = idsBySlug.get(tag.slug);
        return tagId ? {post_id: postId, tag_id: tagId} : null;
      })
      .filter((row): row is {post_id: string; tag_id: string} => Boolean(row));
    if (tagLinks.length > 0) {
      const {error: linkError} = await supabase.from('post_tags').insert(tagLinks);
      if (linkError) return {ok: false, error: tErrors('experimentSaveFailed')};
    }
  }

  const targetStatus = intent === 'publish' ? 'published' : 'draft';
  if (!existing || existing.status !== targetStatus) {
    const {error: statusError} = await supabase
      .from('posts')
      .update({status: targetStatus})
      .eq('id', postId);
    if (statusError) {
      return {ok: false, error: tErrors('experimentSaveFailed')};
    }
  }

  revalidatePath('/', 'layout');
  redirect(
    getPathname({
      locale: safeLocale,
      href:
        intent === 'publish'
          ? {pathname: '/experiments/[slug]', params: {slug}}
          : {pathname: '/experiments/[slug]/edit', params: {slug}},
    }),
  );
}

export async function archiveExperimentAction(
  locale: string,
  experimentId: string,
  _formData?: FormData,
) {
  const safeLocale = resolveLocale(locale);
  const {supabase, profile} = await getSessionContext();
  if (!profile) {
    redirect(getPathname({locale: safeLocale, href: '/login'}));
  }

  const {data: post} = await supabase
    .from('posts')
    .select('id, slug, author_id')
    .eq('id', experimentId)
    .eq('kind', 'experiment')
    .maybeSingle();

  if (!post || post.author_id !== profile.id) {
    redirect(getPathname({locale: safeLocale, href: '/experiments'}));
  }

  await supabase.from('posts').update({status: 'archived'}).eq('id', experimentId);
  revalidatePath('/', 'layout');
  redirect(
    getPathname({
      locale: safeLocale,
      href: {pathname: '/experiments/[slug]', params: {slug: post.slug}},
    }),
  );
}
