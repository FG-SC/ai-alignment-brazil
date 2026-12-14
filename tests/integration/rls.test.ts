import {randomUUID} from 'node:crypto';
import {config as loadEnv} from 'dotenv';
import {createClient, type SupabaseClient} from '@supabase/supabase-js';
import {afterAll, beforeAll, describe, expect, it} from 'vitest';

loadEnv({path: '.env.local', quiet: true});

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !ANON_KEY || !SERVICE_KEY) {
  throw new Error(
    'RLS tests need NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY (load .env.local and start local Supabase first).',
  );
}

const admin = createClient(SUPABASE_URL, SERVICE_KEY, {
  auth: {persistSession: false, autoRefreshToken: false},
});

const runId = randomUUID().slice(0, 8);
const password = 'RlsTestPassword123!';

interface TestUser {
  authId: string;
  profileId: string;
  email: string;
  client: SupabaseClient;
}

const users: TestUser[] = [];
const createdPostIds: string[] = [];

function anonClient() {
  return createClient(SUPABASE_URL!, ANON_KEY!, {
    auth: {persistSession: false, autoRefreshToken: false},
  });
}

async function createUser(
  label: string,
  role: 'member' | 'moderator' | 'admin' = 'member',
): Promise<TestUser> {
  const suffix = randomUUID().slice(0, 6);
  const email = `rls.${label}.${suffix}@example.org`;
  const username = `rls_${label}_${suffix}`;
  const {data, error} = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: {display_name: `Test ${label}`, username},
  });
  if (error || !data.user) {
    throw new Error(`Could not create test user: ${error?.message}`);
  }

  const client = anonClient();
  const {error: signInError} = await client.auth.signInWithPassword({
    email,
    password,
  });
  if (signInError) throw signInError;

  const {data: profile, error: profileError} = await admin
    .from('profiles')
    .select('id')
    .eq('user_id', data.user.id)
    .single();
  if (profileError || !profile) {
    throw new Error(`Could not find profile: ${profileError?.message}`);
  }

  if (role !== 'member') {
    const {error: roleError} = await admin
      .from('user_roles')
      .update({role})
      .eq('profile_id', profile.id);
    if (roleError) throw roleError;
  }

  const created: TestUser = {
    authId: data.user.id,
    profileId: profile.id,
    email,
    client,
  };
  users.push(created);
  return created;
}

async function insertPost(
  client: SupabaseClient,
  payload: Record<string, unknown>,
) {
  const {error} = await client.from('posts').insert(payload);
  if (error) throw new Error(`Post insert failed: ${error.message}`);

  const {data, error: selectError} = await client
    .from('posts')
    .select('id')
    .eq('kind', payload.kind)
    .eq('slug', payload.slug)
    .single();
  if (selectError || !data) {
    throw new Error(`Post lookup failed: ${selectError?.message}`);
  }
  createdPostIds.push(data.id as string);
  return data.id as string;
}

let author: TestUser;
let other: TestUser;
let moderator: TestUser;
let adminUser: TestUser;
let articlePostId: string;
let articleSlug: string;

describe('authorization, RLS and research integrity triggers', () => {
  beforeAll(async () => {
    author = await createUser('author');
    other = await createUser('other');
    moderator = await createUser('moderator', 'moderator');
    adminUser = await createUser('admin', 'admin');

    const {error} = await admin
      .from('profiles')
      .update({
        bio: 'Perfil de teste',
        affiliation: 'Laboratório de Teste',
        research_interests: ['teste'],
      })
      .eq('id', author.profileId);
    if (error) throw error;

    articleSlug = `artigo-rls-${runId}`;
    articlePostId = await insertPost(author.client, {
      kind: 'article',
      author_id: author.profileId,
      slug: articleSlug,
      title: 'Artigo de teste de RLS',
      language: 'pt-BR',
      status: 'draft',
    });

    const {error: articleError} = await author.client.from('articles').insert({
      post_id: articlePostId,
      subtitle: 'Subtítulo',
      content_markdown: '# Conteúdo inicial',
      license: 'CC-BY-4.0',
      reading_minutes: 1,
    });
    if (articleError) throw articleError;
  });

  afterAll(async () => {
    for (const user of users) {
      await admin.auth.admin.deleteUser(user.authId).catch(() => undefined);
    }
    if (createdPostIds.length > 0) {
      await admin.from('posts').delete().in('id', createdPostIds);
    }
  });

  it('creates immutable article revisions on insert and content update', async () => {
    const {count: initialCount} = await admin
      .from('article_revisions')
      .select('id', {count: 'exact', head: true})
      .eq('post_id', articlePostId);
    expect(initialCount).toBe(1);

    const {error} = await author.client
      .from('articles')
      .update({content_markdown: '# Conteúdo revisado'})
      .eq('post_id', articlePostId);
    expect(error).toBeNull();

    const {count} = await admin
      .from('article_revisions')
      .select('id', {count: 'exact', head: true})
      .eq('post_id', articlePostId);
    expect(count).toBe(2);
  });

  it('allows the author to update their own profile', async () => {
    const {error} = await author.client
      .from('profiles')
      .update({bio: 'Biografia atualizada pelo próprio autor'})
      .eq('id', author.profileId);
    expect(error).toBeNull();

    const {data} = await admin
      .from('profiles')
      .select('bio')
      .eq('id', author.profileId)
      .single();
    expect(data?.bio).toBe('Biografia atualizada pelo próprio autor');
  });

  it('prevents another member from editing content or profiles they do not own', async () => {
    await other.client
      .from('posts')
      .update({title: 'Título sequestrado'})
      .eq('id', articlePostId);
    await other.client
      .from('articles')
      .update({content_markdown: '# Conteúdo sequestrado'})
      .eq('post_id', articlePostId);
    await other.client
      .from('profiles')
      .update({bio: 'Biografia sequestrada'})
      .eq('id', author.profileId);

    const {data: post} = await admin
      .from('posts')
      .select('title')
      .eq('id', articlePostId)
      .single();
    expect(post?.title).toBe('Artigo de teste de RLS');

    const {data: article} = await admin
      .from('articles')
      .select('content_markdown')
      .eq('post_id', articlePostId)
      .single();
    expect(article?.content_markdown).toBe('# Conteúdo revisado');

    const {data: profile} = await admin
      .from('profiles')
      .select('bio')
      .eq('id', author.profileId)
      .single();
    expect(profile?.bio).toBe('Biografia atualizada pelo próprio autor');

    const {error: forgedArticle} = await other.client.from('articles').insert({
      post_id: articlePostId,
      subtitle: 'Invasão',
      content_markdown: 'Invasão',
      license: 'CC-BY-4.0',
      reading_minutes: 1,
    });
    expect(forgedArticle).not.toBeNull();
  });

  it('keeps roles out of reach and denies member access to admin RPCs and direct role writes', async () => {
    const {error} = await other.client
      .from('user_roles')
      .update({role: 'admin'})
      .eq('profile_id', other.profileId);
    expect(error).not.toBeNull();

    const {data: role} = await admin
      .from('user_roles')
      .select('role')
      .eq('profile_id', other.profileId)
      .single();
    expect(role?.role).toBe('member');

    const {error: rpcError} = await other.client.rpc('admin_set_featured', {
      p_post_id: articlePostId,
      p_featured: true,
    });
    expect(rpcError?.message).toContain('admin role required');
  });

  it('does not let anonymous callers insert posts', async () => {
    const anonymous = anonClient();
    const {error} = await anonymous.from('posts').insert({
      kind: 'article',
      author_id: author.profileId,
      slug: `anon-${runId}`,
      title: 'Post anônimo',
      language: 'pt-BR',
      status: 'draft',
    });
    expect(error).not.toBeNull();
  });

  it('publishes the article and enforces one vote per member without self-votes', async () => {
    const {error: publishError} = await author.client
      .from('posts')
      .update({status: 'published'})
      .eq('id', articlePostId);
    expect(publishError).toBeNull();

    const {error: otherVoteError} = await other.client.from('votes').insert({
      post_id: articlePostId,
      profile_id: other.profileId,
      value: 1,
    });
    expect(otherVoteError).toBeNull();

    const {data: afterVote} = await admin
      .from('posts')
      .select('upvote_count, downvote_count')
      .eq('id', articlePostId)
      .single();
    expect(afterVote?.upvote_count).toBe(1);

    const {error: duplicateVote} = await other.client.from('votes').insert({
      post_id: articlePostId,
      profile_id: other.profileId,
      value: 1,
    });
    expect(duplicateVote?.code).toBe('23505');

    const {error: selfVoteError} = await author.client.from('votes').insert({
      post_id: articlePostId,
      profile_id: author.profileId,
      value: 1,
    });
    expect(selfVoteError).not.toBeNull();

    const {error: changeVoteError} = await other.client
      .from('votes')
      .update({value: -1})
      .eq('post_id', articlePostId)
      .eq('profile_id', other.profileId);
    expect(changeVoteError).toBeNull();

    const {data: afterChange} = await admin
      .from('posts')
      .select('upvote_count, downvote_count')
      .eq('id', articlePostId)
      .single();
    expect(afterChange?.upvote_count).toBe(0);
    expect(afterChange?.downvote_count).toBe(1);
  });

  it('allows comments from members but not anonymous visitors, and enforces thread depth', async () => {
    const {error: commentError} = await other.client.from('comments').insert({
      post_id: articlePostId,
      author_id: other.profileId,
      body: 'Comentário de teste',
    });
    expect(commentError).toBeNull();

    const {data: root} = await other.client
      .from('comments')
      .select('id')
      .eq('post_id', articlePostId)
      .eq('body', 'Comentário de teste')
      .single();
    expect(root?.id).toBeTruthy();

    const {error: depthError} = await other.client.from('comments').insert({
      post_id: articlePostId,
      author_id: other.profileId,
      parent_id: root!.id,
      body: 'Resposta',
    });
    expect(depthError).toBeNull();

    const {data: reply} = await other.client
      .from('comments')
      .select('id')
      .eq('body', 'Resposta')
      .single();
    expect(reply?.id).toBeTruthy();

    const {error: tooDeepError} = await other.client.from('comments').insert({
      post_id: articlePostId,
      author_id: other.profileId,
      parent_id: reply!.id,
      body: 'Resposta aninhada demais',
    });
    expect(tooDeepError).not.toBeNull();

    const {data: post} = await admin
      .from('posts')
      .select('comment_count')
      .eq('id', articlePostId)
      .single();
    expect(post?.comment_count).toBe(2);

    const {error: anonComment} = await anonClient().from('comments').insert({
      post_id: articlePostId,
      author_id: other.profileId,
      body: 'Comentário anônimo',
    });
    expect(anonComment).not.toBeNull();
  });

  it('hides sensitive experiments until a moderator approves them', async () => {
    const slug = `experimento-sensivel-${runId}`;
    const postId = await insertPost(author.client, {
      kind: 'experiment',
      author_id: author.profileId,
      slug,
      title: 'Experimento sensível de teste',
      language: 'en',
      status: 'draft',
    });

    const {error: experimentError} = await author.client
      .from('experiments')
      .insert({post_id: postId, sensitive: true});
    expect(experimentError).toBeNull();

    const {error: publishError} = await author.client
      .from('posts')
      .update({status: 'published'})
      .eq('id', postId);
    expect(publishError).toBeNull();

    const anonymous = anonClient();
    const {data: anonRowBefore} = await anonymous
      .from('posts')
      .select('id')
      .eq('id', postId);
    expect(anonRowBefore ?? []).toHaveLength(0);

    const {data: otherRowBefore} = await other.client
      .from('posts')
      .select('id')
      .eq('id', postId);
    expect(otherRowBefore ?? []).toHaveLength(0);

    const {data: moderatorRowBefore} = await moderator.client
      .from('posts')
      .select('id')
      .eq('id', postId);
    expect(moderatorRowBefore ?? []).toHaveLength(1);

    const {data: authorRowBefore} = await author.client
      .from('posts')
      .select('id')
      .eq('id', postId);
    expect(authorRowBefore ?? []).toHaveLength(1);

    const {error: approveError} = await moderator.client.rpc(
      'admin_approve_sensitive',
      {p_post_id: postId, p_approve: true},
    );
    expect(approveError).toBeNull();

    const {data: anonRowAfter} = await anonymous
      .from('posts')
      .select('id')
      .eq('id', postId);
    expect(anonRowAfter ?? []).toHaveLength(1);
  });

  it('requires a repository commit before publishing and versions published experiment changes', async () => {
    const slug = `experimento-repo-${runId}`;
    const postId = await insertPost(author.client, {
      kind: 'experiment',
      author_id: author.profileId,
      slug,
      title: 'Experimento com repositório de teste',
      language: 'pt-BR',
      status: 'draft',
    });

    const {error: experimentError} = await author.client
      .from('experiments')
      .insert({post_id: postId});
    expect(experimentError).toBeNull();

    const {error: repoInsertError} = await author.client
      .from('experiment_repositories')
      .insert({
        experiment_id: postId,
        url: 'https://github.com/example/demo',
        owner: 'example',
        repo_name: 'demo',
        branch: 'main',
        commit_hash: null,
        installation_markdown: 'npm install',
      });
    expect(repoInsertError).toBeNull();

    const {error: publishWithoutCommit} = await author.client
      .from('posts')
      .update({status: 'published'})
      .eq('id', postId);
    expect(publishWithoutCommit).not.toBeNull();

    const {data: stillDraft} = await admin
      .from('posts')
      .select('status')
      .eq('id', postId)
      .single();
    expect(stillDraft?.status).toBe('draft');

    const commit = 'abcdef0123456789abcdef0123456789abcdef01';
    const {error: commitError} = await author.client
      .from('experiment_repositories')
      .update({commit_hash: commit})
      .eq('experiment_id', postId);
    expect(commitError).toBeNull();

    const {error: publishError} = await author.client
      .from('posts')
      .update({status: 'published'})
      .eq('id', postId);
    expect(publishError).toBeNull();

    const {data: versionsAfterPublish} = await admin
      .from('experiment_versions')
      .select('version_number, content')
      .eq('experiment_id', postId)
      .order('version_number', {ascending: true});
    expect(versionsAfterPublish?.map((row) => row.version_number)).toEqual([1]);
    expect(versionsAfterPublish?.[0]?.content?.repo?.commit_hash).toBe(commit);

    const {error: resultsError} = await author.client
      .from('experiments')
      .update({results: 'Resultado revisado após publicação'})
      .eq('post_id', postId);
    expect(resultsError).toBeNull();

    const {data: versionsAfterEdit} = await admin
      .from('experiment_versions')
      .select('version_number, content')
      .eq('experiment_id', postId)
      .order('version_number', {ascending: true});
    expect(versionsAfterEdit?.map((row) => row.version_number)).toEqual([1, 2]);
    expect(versionsAfterEdit?.[1]?.content?.results).toBe(
      'Resultado revisado após publicação',
    );

    const {error: updateByOther} = await other.client
      .from('experiments')
      .update({results: 'Alterado por outra pessoa'})
      .eq('post_id', postId);
    expect(updateByOther).toBeNull();

    const {data: unchanged} = await admin
      .from('experiment_versions')
      .select('version_number')
      .eq('experiment_id', postId)
      .order('version_number', {ascending: true});
    expect(unchanged?.map((row) => row.version_number)).toEqual([1, 2]);
  });

  it('allows an administrator to assign roles through the vetted RPC', async () => {
    const {error} = await adminUser.client.rpc('admin_set_role', {
      p_profile_id: other.profileId,
      p_role: 'moderator',
    });
    expect(error).toBeNull();

    const {data: role} = await admin
      .from('user_roles')
      .select('role')
      .eq('profile_id', other.profileId)
      .single();
    expect(role?.role).toBe('moderator');

    await admin
      .from('user_roles')
      .update({role: 'member'})
      .eq('profile_id', other.profileId);
  });

  it('anonymizes deleted accounts while retaining authored research records', async () => {
    const deletedUser = await createUser('deleted');
    const slug = `artigo-anon-${runId}`;
    const postId = await insertPost(deletedUser.client, {
      kind: 'article',
      author_id: deletedUser.profileId,
      slug,
      title: 'Artigo de pessoa removida',
      language: 'pt-BR',
      status: 'draft',
    });
    const {error: articleError} = await deletedUser.client.from('articles').insert({
      post_id: postId,
      subtitle: 'Registro preservado',
      content_markdown: '# Conteúdo preservado',
      license: 'CC-BY-4.0',
      reading_minutes: 1,
    });
    expect(articleError).toBeNull();

    const {error: deleteError} = await admin.auth.admin.deleteUser(deletedUser.authId);
    expect(deleteError).toBeNull();

    const {data: profile} = await admin
      .from('profiles')
      .select(
        'display_name, bio, avatar_url, location, affiliation, research_interests, github_url, website_url, linkedin_url, deleted_at, user_id, username',
      )
      .eq('id', deletedUser.profileId)
      .single();
    expect(profile?.deleted_at).not.toBeNull();
    expect(profile?.user_id).toBeNull();
    expect(profile?.username.startsWith('deleted_')).toBe(true);
    expect(profile?.display_name).toBe('Conta removida');
    expect(profile?.bio).toBeNull();
    expect(profile?.avatar_url).toBeNull();
    expect(profile?.research_interests).toEqual([]);

    const {data: preservedPost} = await admin
      .from('posts')
      .select('id, author_id')
      .eq('id', postId)
      .single();
    expect(preservedPost?.author_id).toBe(deletedUser.profileId);
  });
});
