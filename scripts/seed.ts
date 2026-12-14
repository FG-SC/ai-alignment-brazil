/**
 * Seeds the fictional demonstration dataset against a Supabase instance.
 *
 * Intended for local development after `npm run db:reset`, or for an explicitly
 * designated demo deployment. It uses the service-role key, so it refuses to
 * run in production unless ALLOW_DEMO_SEED=true is set on purpose.
 */
import {config} from 'dotenv';
import {createClient} from '@supabase/supabase-js';
import {
  seedArticles,
  seedComments,
  seedData,
  seedExperiments,
  seedPeople,
  seedReports,
  seedVotes,
} from './seed-data';
import {readingMinutes} from '../src/lib/format';
import {cleanTags} from '../src/lib/slug';
import {parseGitHubRepositoryUrl} from '../src/lib/github';

config({path: '.env.local', quiet: true});

const DEMO_PASSWORD = 'DemoPass123!';
const FEATURED_EXPERIMENTS = new Set([
  'sondas-de-recusa-em-portugues',
  'preferencias-e-desacordo-de-anotadores',
  'probing-strategic-omission',
]);

function fail(message: string): never {
  console.error(`\nSeed failed: ${message}`);
  process.exit(1);
}

function daysAgo(days: number) {
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
}

async function main() {
  if (
    (process.env.VERCEL_ENV === 'production' ||
      process.env.NODE_ENV === 'production') &&
    process.env.ALLOW_DEMO_SEED !== 'true'
  ) {
    fail(
      'refusing to seed demo content in production. Set ALLOW_DEMO_SEED=true only for a deliberate demo deployment.',
    );
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    fail(
      'NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set (locally in .env.local).',
    );
  }

  const admin = createClient(url, serviceKey, {
    auth: {autoRefreshToken: false, persistSession: false},
  });

  const {data: existingProfiles, error: existingError} = await admin
    .from('profiles')
    .select('id')
    .in(
      'username',
      seedPeople.map((person) => person.username),
    )
    .limit(1);

  if (existingError) fail(existingError.message);
  if (existingProfiles && existingProfiles.length > 0) {
    fail(
      'demo content already exists. Run `npm run db:reset` and then `npm run db:seed` for a clean local reseed.',
    );
  }

  console.log('Seeding people…');
  const profilesByKey = new Map<
    string,
    {id: string; username: string; displayName: string}
  >();

  for (const person of seedPeople) {
    const {data: created, error: createError} = await admin.auth.admin.createUser({
      email: person.email,
      password: DEMO_PASSWORD,
      email_confirm: true,
      user_metadata: {
        display_name: person.displayName,
        username: person.username,
        locale: 'pt-BR',
        language: 'pt-BR',
      },
    });

    if (createError || !created.user) {
      fail(
        `could not create ${person.email}: ${createError?.message ?? 'no user returned'}`,
      );
    }

    const {data: profile, error: profileError} = await admin
      .from('profiles')
      .update({
        display_name: person.displayName,
        username: person.username,
        bio: person.bio,
        location: person.location,
        affiliation: person.affiliation,
        research_interests: person.researchInterests,
        github_url: person.githubUrl ?? null,
        website_url: person.websiteUrl ?? null,
        linkedin_url: person.linkedinUrl ?? null,
        is_demo: true,
      })
      .eq('user_id', created.user.id)
      .select('id')
      .single();

    if (profileError || !profile) {
      fail(
        `could not update profile for ${person.username}: ${profileError?.message ?? 'no profile returned'}`,
      );
    }

    const {error: roleError} = await admin
      .from('user_roles')
      .update({role: person.role})
      .eq('profile_id', profile.id);
    if (roleError) fail(`could not set role for ${person.username}: ${roleError.message}`);

    profilesByKey.set(person.key, {
      id: profile.id,
      username: person.username,
      displayName: person.displayName,
    });
  }

  // Resolve real GitHub repository metadata before touching content tables.
  console.log('Fetching GitHub repository metadata…');
  const repositoryMetadata = new Map<
    string,
    {
      url: string;
      owner: string;
      repo: string;
      branch: string;
      commit: string;
      description: string | null;
      language: string | null;
      stars: number | null;
      license: string | null;
      repoUpdatedAt: string | null;
    }
  >();

  const ghHeaders: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'ai-alignment-brazil-demo-seed',
    'X-GitHub-Api-Version': '2022-11-28',
  };
  if (process.env.GITHUB_TOKEN) {
    ghHeaders.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  }

  for (const experiment of seedExperiments) {
    if (!experiment.repository) continue;
    const parsed = parseGitHubRepositoryUrl(experiment.repository.url);
    if (!parsed) {
      fail(`invalid repository URL for ${experiment.slug}: ${experiment.repository.url}`);
    }
    const cacheKey = `${parsed.url}@${experiment.repository.branch}`;
    if (repositoryMetadata.has(cacheKey)) continue;

    const repoResponse = await fetch(
      `https://api.github.com/repos/${parsed.owner}/${parsed.repo}`,
      {headers: ghHeaders},
    );
    if (!repoResponse.ok) {
      fail(
        `GitHub metadata request for ${parsed.url} returned ${repoResponse.status}. ` +
          'Add GITHUB_TOKEN to .env.local if the unauthenticated rate limit was reached.',
      );
    }
    const repoJson = (await repoResponse.json()) as {
      description?: string | null;
      language?: string | null;
      stargazers_count?: number;
      license?: {spdx_id?: string | null; name?: string | null} | null;
      pushed_at?: string | null;
      updated_at?: string | null;
    };

    const commitResponse = await fetch(
      `https://api.github.com/repos/${parsed.owner}/${parsed.repo}/commits/${encodeURIComponent(experiment.repository.branch)}`,
      {headers: ghHeaders},
    );
    if (!commitResponse.ok) {
      fail(
        `GitHub commit lookup for ${parsed.url}@${experiment.repository.branch} returned ${commitResponse.status}.`,
      );
    }
    const commitJson = (await commitResponse.json()) as {sha?: string};
    if (!commitJson.sha || !/^[0-9a-f]{40}$/.test(commitJson.sha)) {
      fail(`GitHub returned no valid commit SHA for ${parsed.url}.`);
    }

    repositoryMetadata.set(cacheKey, {
      url: parsed.url,
      owner: parsed.owner,
      repo: parsed.repo,
      branch: experiment.repository.branch || 'main',
      commit: commitJson.sha,
      description: repoJson.description ?? null,
      language: repoJson.language ?? null,
      stars: typeof repoJson.stargazers_count === 'number' ? repoJson.stargazers_count : null,
      license: repoJson.license?.spdx_id || repoJson.license?.name || null,
      repoUpdatedAt: repoJson.pushed_at ?? repoJson.updated_at ?? null,
    });
  }

  // Prepare all tags once. Seeded tag arrays are human-readable labels.
  const allTags = new Map<string, {slug: string; name: string}>();
  for (const item of [...seedExperiments, ...seedArticles]) {
    for (const tag of cleanTags(item.tags.join(','))) {
      if (!allTags.has(tag.slug)) allTags.set(tag.slug, tag);
    }
  }

  const {error: tagsError} = await admin
    .from('tags')
    .upsert([...allTags.values()], {onConflict: 'slug', ignoreDuplicates: true});
  if (tagsError) fail(`could not create tags: ${tagsError.message}`);

  const {data: tagRows, error: tagFetchError} = await admin
    .from('tags')
    .select('id, slug')
    .in('slug', [...allTags.keys()]);
  if (tagFetchError || !tagRows) fail(`could not fetch tags: ${tagFetchError?.message}`);
  const tagIdBySlug = new Map(
    (tagRows as Array<{id: string; slug: string}>).map((tag) => [tag.slug, tag.id]),
  );

  async function attachTags(postId: string, labels: string[]) {
    const rows = cleanTags(labels.join(','))
      .map((tag) => {
        const tagId = tagIdBySlug.get(tag.slug);
        return tagId ? {post_id: postId, tag_id: tagId} : null;
      })
      .filter(Boolean) as Array<{post_id: string; tag_id: string}>;
    if (rows.length === 0) return;
    const {error} = await admin.from('post_tags').insert(rows);
    if (error) fail(`could not attach tags: ${error.message}`);
  }

  const postsBySlug = new Map<
    string,
    {id: string; kind: 'article' | 'experiment'; authorId: string}
  >();
  const experimentPostIdsBySlug = new Map<string, string>();

  console.log('Seeding experiments…');
  for (let index = 0; index < seedExperiments.length; index += 1) {
    const experiment = seedExperiments[index];
    const author = profilesByKey.get(experiment.authorKey);
    if (!author) fail(`unknown author key: ${experiment.authorKey}`);

    const {data: post, error: postError} = await admin
      .from('posts')
      .insert({
        kind: 'experiment',
        author_id: author.id,
        slug: experiment.slug,
        title: experiment.title,
        language: experiment.language,
        status: 'draft',
        is_demo: true,
        is_featured: FEATURED_EXPERIMENTS.has(experiment.slug),
      })
      .select('id')
      .single();
    if (postError || !post) {
      fail(`could not create experiment post ${experiment.slug}: ${postError?.message}`);
    }

    const {error: experimentError} = await admin.from('experiments').insert({
      post_id: post.id,
      summary: experiment.summary,
      research_question: experiment.researchQuestion,
      hypothesis: experiment.hypothesis,
      category: experiment.category,
      stage: experiment.stage,
      methodology: experiment.methodology,
      models: experiment.models,
      datasets: experiment.datasets,
      metrics: experiment.metrics,
      results: experiment.results,
      conclusions: experiment.conclusions,
      limitations: experiment.limitations,
      future_directions: experiment.futureDirections,
      contributors: experiment.contributors,
      license: experiment.license,
      sensitive: experiment.sensitive,
    });
    if (experimentError) {
      fail(`could not create experiment ${experiment.slug}: ${experimentError.message}`);
    }

    if (experiment.repository) {
      const parsed = parseGitHubRepositoryUrl(experiment.repository.url);
      if (!parsed) fail(`invalid repository URL for ${experiment.slug}`);
      const metadata = repositoryMetadata.get(
        `${parsed.url}@${experiment.repository.branch}`,
      );
      if (!metadata) fail(`missing repository metadata for ${experiment.slug}`);

      const {error: repositoryError} = await admin
        .from('experiment_repositories')
        .insert({
          experiment_id: post.id,
          url: metadata.url,
          owner: metadata.owner,
          repo_name: metadata.repo,
          branch: metadata.branch,
          commit_hash: metadata.commit,
          installation_markdown: experiment.repository.installationMarkdown,
          description: metadata.description,
          language: metadata.language,
          stars: metadata.stars,
          license: metadata.license,
          repo_updated_at: metadata.repoUpdatedAt,
          fetched_at: new Date().toISOString(),
        });
      if (repositoryError) {
        fail(`could not link repository for ${experiment.slug}: ${repositoryError.message}`);
      }
    }

    await attachTags(post.id, experiment.tags);

    const {error: publishError} = await admin
      .from('posts')
      .update({status: 'published', published_at: daysAgo(index * 2 + 1)})
      .eq('id', post.id);
    if (publishError) fail(`could not publish ${experiment.slug}: ${publishError.message}`);

    postsBySlug.set(experiment.slug, {
      id: post.id,
      kind: 'experiment',
      authorId: author.id,
    });
    experimentPostIdsBySlug.set(experiment.slug, post.id);
  }

  console.log('Seeding articles…');
  for (let index = 0; index < seedArticles.length; index += 1) {
    const article = seedArticles[index];
    const author = profilesByKey.get(article.authorKey);
    if (!author) fail(`unknown author key: ${article.authorKey}`);

    const {data: post, error: postError} = await admin
      .from('posts')
      .insert({
        kind: 'article',
        author_id: author.id,
        slug: article.slug,
        title: article.title,
        language: article.language,
        status: 'draft',
        is_demo: true,
        is_featured: article.featured,
      })
      .select('id')
      .single();
    if (postError || !post) {
      fail(`could not create article post ${article.slug}: ${postError?.message}`);
    }

    const {error: articleError} = await admin.from('articles').insert({
      post_id: post.id,
      subtitle: article.subtitle,
      content_markdown: article.contentMarkdown,
      cover_image_url: null,
      license: article.license,
      reading_minutes: readingMinutes(article.contentMarkdown),
    });
    if (articleError) {
      fail(`could not create article ${article.slug}: ${articleError.message}`);
    }

    await attachTags(post.id, article.tags);

    const linkedIds = article.linkedExperimentSlugs
      .map((slug) => experimentPostIdsBySlug.get(slug))
      .filter(Boolean) as string[];
    if (linkedIds.length > 0) {
      const {error: linkError} = await admin.from('article_experiments').insert(
        linkedIds.map((experimentId) => ({
          article_id: post.id,
          experiment_id: experimentId,
        })),
      );
      if (linkError) fail(`could not link experiments for ${article.slug}: ${linkError.message}`);
    }

    const {error: publishError} = await admin
      .from('posts')
      .update({
        status: 'published',
        published_at: daysAgo(index * 3 + 2),
      })
      .eq('id', post.id);
    if (publishError) fail(`could not publish ${article.slug}: ${publishError.message}`);

    postsBySlug.set(article.slug, {
      id: post.id,
      kind: 'article',
      authorId: author.id,
    });
  }

  console.log('Seeding comments…');
  const commentsByPost = new Map<string, Array<{id: string; body: string}>>();

  for (const thread of seedComments) {
    const post = postsBySlug.get(thread.postSlug);
    if (!post) fail(`comment references unknown post: ${thread.postSlug}`);
    const author = profilesByKey.get(thread.authorKey);
    if (!author) fail(`comment references unknown author: ${thread.authorKey}`);

    const {data: root, error: rootError} = await admin
      .from('comments')
      .insert({
        post_id: post.id,
        author_id: author.id,
        body: thread.body,
      })
      .select('id')
      .single();
    if (rootError || !root) {
      fail(`could not create comment on ${thread.postSlug}: ${rootError?.message}`);
    }

    const list = commentsByPost.get(thread.postSlug) ?? [];
    list.push({id: root.id, body: thread.body});
    commentsByPost.set(thread.postSlug, list);

    for (const reply of thread.replies ?? []) {
      const replyAuthor = profilesByKey.get(reply.authorKey);
      if (!replyAuthor) fail(`reply references unknown author: ${reply.authorKey}`);
      const {data: replyRow, error: replyError} = await admin
        .from('comments')
        .insert({
          post_id: post.id,
          author_id: replyAuthor.id,
          parent_id: root.id,
          body: reply.body,
        })
        .select('id')
        .single();
      if (replyError || !replyRow) {
        fail(`could not create reply on ${thread.postSlug}: ${replyError?.message}`);
      }
      list.push({id: replyRow.id, body: reply.body});
    }
  }

  console.log('Seeding votes…');
  for (const vote of seedVotes) {
    const post = postsBySlug.get(vote.postSlug);
    if (!post) fail(`vote references unknown post: ${vote.postSlug}`);
    const voter = profilesByKey.get(vote.voterKey);
    if (!voter) fail(`vote references unknown person: ${vote.voterKey}`);
    if (post.authorId === voter.id) {
      fail(`seed vote is a self-vote on ${vote.postSlug} by ${vote.voterKey}`);
    }
    const {error} = await admin.from('votes').insert({
      post_id: post.id,
      profile_id: voter.id,
      value: vote.value,
    });
    if (error) fail(`could not create vote for ${vote.postSlug}: ${error.message}`);
  }

  console.log('Seeding reports…');
  for (const report of seedReports) {
    const reporter = profilesByKey.get(report.reporterKey);
    if (!reporter) fail(`report references unknown reporter: ${report.reporterKey}`);

    let commentId: string | null = null;
    let postId: string | null = null;

    if (report.targetComment) {
      const target = report.targetComment;
      if (!postsBySlug.has(target.postSlug)) {
        fail(`report references unknown post: ${target.postSlug}`);
      }
      const matches = (commentsByPost.get(target.postSlug) ?? []).filter((comment) =>
        comment.body.startsWith(target.bodyPrefix),
      );
      if (matches.length !== 1) {
        fail(
          `report comment target prefix matched ${matches.length} comments in ${target.postSlug}`,
        );
      }
      commentId = matches[0].id;
    } else if (report.targetPostSlug) {
      postId = postsBySlug.get(report.targetPostSlug)?.id ?? null;
      if (!postId) fail(`report references unknown post: ${report.targetPostSlug}`);
    } else {
      fail('report has no target');
    }

    const {error} = await admin.from('reports').insert({
      reporter_id: reporter.id,
      post_id: commentId ? null : postId,
      comment_id: commentId,
      reason: report.reason,
      details: report.details,
    });
    if (error) fail(`could not create report: ${error.message}`);
  }

  console.log('\nDemo data seeded successfully.');
  console.log(`People: ${seedData.people.length}`);
  console.log(`Articles: ${seedData.articles.length}`);
  console.log(
    `Experiments: ${seedData.experiments.length} (${seedData.experiments.filter((e) => e.sensitive).length} sensitive, pending review)`,
  );
  console.log('Demo accounts (password: DemoPass123!):');
  for (const person of seedPeople) {
    console.log(`  ${person.role.padEnd(9)} ${person.email}  @${person.username}`);
  }
  console.log(
    '\nThe sensitive experiment is intentionally pending and should be reviewed in /admin/content.',
  );
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
