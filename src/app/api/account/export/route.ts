import {NextResponse} from 'next/server';
import {createClient} from '@/lib/supabase/server';

export async function GET() {
  const supabase = await createClient();
  const {
    data: {user},
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({error: 'authentication required'}, {status: 401});
  }

  const {data: profile} = await supabase
    .from('profiles')
    .select(
      'id, username, display_name, avatar_url, bio, location, affiliation, research_interests, github_url, website_url, linkedin_url, created_at, updated_at',
    )
    .eq('user_id', user.id)
    .maybeSingle();

  if (!profile) {
    return NextResponse.json({error: 'profile not found'}, {status: 404});
  }

  const [rolesResult, postsResult, commentsResult, votesResult, reportsResult] =
    await Promise.all([
      supabase.from('user_roles').select('role').eq('profile_id', profile.id),
      supabase
        .from('posts')
        .select(
          'id, kind, slug, title, language, status, moderation_status, created_at, published_at, updated_at, is_featured',
        )
        .eq('author_id', profile.id)
        .order('created_at', {ascending: true}),
      supabase
        .from('comments')
        .select('id, post_id, parent_id, body, status, created_at, updated_at, deleted_at')
        .eq('author_id', profile.id)
        .order('created_at', {ascending: true}),
      supabase
        .from('votes')
        .select('post_id, value, created_at, updated_at')
        .eq('profile_id', profile.id),
      supabase
        .from('reports')
        .select('id, post_id, comment_id, reason, details, status, created_at, resolved_at')
        .eq('reporter_id', profile.id)
        .order('created_at', {ascending: true}),
    ]);

  const posts = (postsResult.data ?? []) as Array<Record<string, unknown>>;
  const postIds = posts.map((post) => String(post.id));
  const experimentIds = posts
    .filter((post) => post.kind === 'experiment')
    .map((post) => String(post.id));

  const [articlesResult, experimentsResult, repositoriesResult] = await Promise.all([
    postIds.length
      ? supabase
          .from('articles')
          .select(
            'post_id, subtitle, content_markdown, cover_image_url, license, reading_minutes',
          )
          .in('post_id', postIds)
      : Promise.resolve({data: [], error: null}),
    experimentIds.length
      ? supabase
          .from('experiments')
          .select(
            'post_id, summary, research_question, hypothesis, category, stage, methodology, models, datasets, metrics, results, conclusions, limitations, future_directions, contributors, license, sensitive',
          )
          .in('post_id', experimentIds)
      : Promise.resolve({data: [], error: null}),
    experimentIds.length
      ? supabase
          .from('experiment_repositories')
          .select(
            'experiment_id, url, owner, repo_name, branch, commit_hash, installation_markdown, description, language, stars, license, repo_updated_at, fetched_at',
          )
          .in('experiment_id', experimentIds)
      : Promise.resolve({data: [], error: null}),
  ]);

  const payload = {
    exportedAt: new Date().toISOString(),
    note: 'This export contains your account data and contributions. Other users’ personal data is not included.',
    account: {
      id: user.id,
      email: user.email ?? null,
      createdAt: user.created_at,
    },
    profile,
    roles: rolesResult.data ?? [],
    posts,
    articles: articlesResult.data ?? [],
    experiments: experimentsResult.data ?? [],
    repositories: repositoriesResult.data ?? [],
    comments: commentsResult.data ?? [],
    votes: votesResult.data ?? [],
    reports: reportsResult.data ?? [],
  };

  return new NextResponse(JSON.stringify(payload, null, 2), {
    status: 200,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': 'attachment; filename="alignment-brazil-account-export.json"',
      'Cache-Control': 'no-store',
    },
  });
}
