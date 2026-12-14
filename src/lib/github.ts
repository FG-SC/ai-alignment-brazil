export interface ParsedGitHubRepository {
  url: string;
  owner: string;
  repo: string;
}

const GITHUB_HOSTS = new Set(['github.com', 'www.github.com']);
const OWNER_RE = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/;
const REPO_RE = /^[A-Za-z0-9._-]{1,100}$/;

/**
 * Accept only an explicit https://github.com/{owner}/{repo} repository URL.
 * Branches, credentials, query strings and extra path segments are rejected;
 * the editor asks for branch and commit separately.
 */
export function parseGitHubRepositoryUrl(
  input: string | null | undefined,
): ParsedGitHubRepository | null {
  if (!input) return null;
  const candidate = input.trim();
  if (!candidate || candidate.length > 300) return null;

  let url: URL;
  try {
    url = new URL(candidate);
  } catch {
    return null;
  }

  if (url.protocol !== 'https:') return null;
  if (!GITHUB_HOSTS.has(url.hostname.toLowerCase())) return null;
  if (url.username || url.password || url.port || url.search || url.hash) {
    return null;
  }

  const segments = url.pathname.split('/').filter(Boolean);
  if (segments.length !== 2) return null;

  const owner = segments[0];
  let repo = segments[1];
  if (repo.toLowerCase().endsWith('.git')) {
    repo = repo.slice(0, -4);
  }

  if (!OWNER_RE.test(owner) || !REPO_RE.test(repo)) return null;
  if (repo === '.' || repo === '..') return null;

  return {
    url: `https://github.com/${owner}/${repo}`,
    owner,
    repo,
  };
}

export function normalizeCommitHash(input: string | null | undefined) {
  if (!input) return null;
  const value = input.trim().toLowerCase();
  return /^[0-9a-f]{7,40}$/.test(value) ? value : null;
}

export function isValidBranchName(input: string | null | undefined) {
  if (!input) return true;
  const value = input.trim();
  if (!value || value.length > 100) return false;
  if (value.startsWith('/') || value.endsWith('/') || value.endsWith('.')) {
    return false;
  }
  if (value.includes('..') || value.includes('@{') || value.includes('//')) {
    return false;
  }
  if (/[\u0000-\u0020~^:?*\[\\]/.test(value)) return false;
  if (value.endsWith('.lock')) return false;
  return true;
}

export function archiveUrl(repository: {
  owner: string;
  repo_name: string;
  commit_hash?: string | null;
}) {
  const ref = repository.commit_hash || 'HEAD';
  return `https://github.com/${repository.owner}/${repository.repo_name}/archive/${ref}.zip`;
}
