import 'server-only';

export interface GitHubRepositoryMetadata {
  description: string | null;
  language: string | null;
  stars: number | null;
  license: string | null;
  repoUpdatedAt: string | null;
  defaultBranch: string | null;
}

function githubHeaders() {
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'ai-alignment-brazil-app',
    'X-GitHub-Api-Version': '2022-11-28',
  };
  if (process.env.GITHUB_TOKEN) {
    headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  }
  return headers;
}

export async function fetchGitHubRepositoryMetadata(
  owner: string,
  repo: string,
): Promise<{metadata: GitHubRepositoryMetadata | null; error: string | null}> {
  try {
    const response = await fetch(
      `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`,
      {headers: githubHeaders(), cache: 'no-store'},
    );
    if (!response.ok) {
      return {
        metadata: null,
        error: `GitHub returned ${response.status}`,
      };
    }
    const data = (await response.json()) as {
      description?: string | null;
      language?: string | null;
      stargazers_count?: number;
      license?: {spdx_id?: string | null; name?: string | null} | null;
      pushed_at?: string | null;
      updated_at?: string | null;
      default_branch?: string | null;
    };

    return {
      metadata: {
        description: data.description ?? null,
        language: data.language ?? null,
        stars:
          typeof data.stargazers_count === 'number'
            ? data.stargazers_count
            : null,
        license: data.license?.spdx_id || data.license?.name || null,
        repoUpdatedAt: data.pushed_at ?? data.updated_at ?? null,
        defaultBranch: data.default_branch ?? null,
      },
      error: null,
    };
  } catch {
    return {metadata: null, error: 'GitHub request failed'};
  }
}

export async function resolveGitHubBranchCommit(
  owner: string,
  repo: string,
  branch: string,
): Promise<{commit: string | null; error: string | null}> {
  try {
    const response = await fetch(
      `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/commits/${encodeURIComponent(branch)}`,
      {headers: githubHeaders(), cache: 'no-store'},
    );
    if (!response.ok) {
      return {commit: null, error: `GitHub returned ${response.status}`};
    }
    const data = (await response.json()) as {sha?: string};
    if (!data.sha || !/^[0-9a-f]{40}$/.test(data.sha)) {
      return {commit: null, error: 'GitHub returned no commit SHA'};
    }
    return {commit: data.sha, error: null};
  } catch {
    return {commit: null, error: 'GitHub request failed'};
  }
}
