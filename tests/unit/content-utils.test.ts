import {describe, expect, it} from 'vitest';
import {
  buildArticleBibTeX,
  buildExperimentBibTeX,
} from '@/lib/citations';
import {
  isValidBranchName,
  normalizeCommitHash,
  parseGitHubRepositoryUrl,
} from '@/lib/github';
import {detectRasterImage} from '@/lib/images';
import {slugify, cleanTags} from '@/lib/slug';
import {switchLocalePath} from '@/i18n/switch-locale';
import {LICENSE_LABEL_KEYS, LICENSES} from '@/lib/types';
import ptMessages from '../../messages/pt-BR.json';

describe('slugify and tags', () => {
  it('removes accents and collapses separators', () => {
    expect(slugify('Avaliação em Português: não é traduzir!')).toBe(
      'avaliacao-em-portugues-nao-e-traduzir',
    );
    expect(slugify('  --Já--  ')).toBe('ja');
  });

  it('deduplicates tags by slug and keeps a readable label', () => {
    expect(cleanTags('Português brasileiro, portugues brasileiro, LLM como juiz')).toEqual([
      {slug: 'portugues-brasileiro', name: 'Português brasileiro'},
      {slug: 'llm-como-juiz', name: 'LLM como juiz'},
    ]);
  });
});

describe('GitHub URL validation', () => {
  it('accepts only canonical public HTTPS repository URLs', () => {
    expect(parseGitHubRepositoryUrl('https://github.com/TransformerLensOrg/TransformerLens/')).toEqual({
      url: 'https://github.com/TransformerLensOrg/TransformerLens',
      owner: 'TransformerLensOrg',
      repo: 'TransformerLens',
    });
    expect(parseGitHubRepositoryUrl('https://github.com/o/r.git')?.url).toBe(
      'https://github.com/o/r',
    );
  });

  it.each([
    'http://github.com/owner/repo',
    'https://gitlab.com/owner/repo',
    'https://github.com/owner/repo/tree/main',
    'https://user:pass@github.com/owner/repo',
    'https://github.com/owner/repo?tab=readme',
    'javascript:alert(1)',
    'https://github.com/owner/..',
    'https://github.com/owner/repo/extra/',
    '',
  ])('rejects %s', (value) => {
    expect(parseGitHubRepositoryUrl(value)).toBeNull();
  });

  it('normalizes commits and rejects invalid branch names', () => {
    expect(normalizeCommitHash('  ABCDEF1 ')).toBe('abcdef1');
    expect(normalizeCommitHash('xyz')).toBeNull();
    expect(isValidBranchName('main')).toBe(true);
    expect(isValidBranchName('feature/align-pt')).toBe(true);
    expect(isValidBranchName('bad branch')).toBe(false);
    expect(isValidBranchName('bad..branch')).toBe(false);
  });
});

describe('BibTeX citations', () => {
  it('builds an article citation with the license and URL', () => {
    const bib = buildArticleBibTeX({
      title: 'Avaliar em português não é traduzir',
      authors: ['Rafael Nogueira'],
      publishedAt: '2026-12-12T12:00:00Z',
      url: 'https://example.org/artigos/avaliar-em-portugues',
      siteName: 'Alinhamento Brasil',
      language: 'pt-BR',
      license: 'CC-BY-4.0',
    });
    expect(bib).toContain('@article{nogueira2026avaliar');
    expect(bib).toContain('journal = {Alinhamento Brasil}');
    expect(bib).toContain('CC-BY-4.0; pt-BR');
  });

  it('builds an experiment citation with version, commit and repository', () => {
    const bib = buildExperimentBibTeX({
      title: 'Probing strategic omission',
      authors: ['Marina Costa', 'Camila Duarte'],
      publishedAt: '2026-12-10T12:00:00Z',
      url: 'https://example.org/experimentos/probing',
      siteName: 'Alinhamento Brasil',
      version: 2,
      repositoryUrl: 'https://github.com/example/repo',
      commitHash: 'abcdef0123456789',
      license: 'CC0-1.0',
    });
    expect(bib).toContain('@misc{costa2026probingv2');
    expect(bib).toContain('version 2; commit abcdef0123456789');
    expect(bib).toContain('repository = {https://github.com/example/repo}');
  });
});

describe('raster image magic bytes', () => {
  it('detects JPEG, PNG and WebP', () => {
    expect(detectRasterImage(new Uint8Array([0xff, 0xd8, 0xff, 0, 0, 0, 0, 0, 0, 0, 0, 0])))?.toMatchObject({
      contentType: 'image/jpeg',
      extension: 'jpg',
    });
    expect(
      detectRasterImage(
        new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]),
      ),
    )?.toMatchObject({contentType: 'image/png', extension: 'png'});

    const webp = new Uint8Array(12);
    webp.set([0x52, 0x49, 0x46, 0x46], 0);
    webp.set([0x57, 0x45, 0x42, 0x50], 8);
    expect(detectRasterImage(webp))?.toMatchObject({
      contentType: 'image/webp',
      extension: 'webp',
    });
  });

  it('rejects SVG and arbitrary HTML', () => {
    const svg = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
    expect(detectRasterImage(svg)).toBeNull();
    expect(detectRasterImage(new TextEncoder().encode('<html><script>alert(1)</script>'))).toBeNull();
  });
});

describe('locale path switching', () => {
  it('maps localized pathnames and dynamic params', () => {
    expect(switchLocalePath('/artigos/meu-artigo', 'pt-BR', 'en')).toBe(
      '/en/articles/meu-artigo',
    );
    expect(switchLocalePath('/en/experiments/foo', 'en', 'pt-BR')).toBe(
      '/experimentos/foo',
    );
    expect(switchLocalePath('/artigos/novo', 'pt-BR', 'en')).toBe(
      '/en/articles/new',
    );
    expect(switchLocalePath('/experimentos/foo/editar', 'pt-BR', 'en')).toBe(
      '/en/experiments/foo/edit',
    );
    expect(switchLocalePath('/pessoas/marina_costa', 'pt-BR', 'en')).toBe(
      '/en/people/marina_costa',
    );
  });

  it('handles the root and locale prefixes', () => {
    expect(switchLocalePath('/', 'pt-BR', 'en')).toBe('/en');
    expect(switchLocalePath('/en', 'en', 'pt-BR')).toBe('/');
    expect(switchLocalePath('/en/articles', 'en', 'pt-BR')).toBe('/artigos');
    expect(switchLocalePath('/artigos?tag=x', 'pt-BR', 'en')).toBe(
      '/en/articles',
    );
  });
});

describe('message integrity', () => {
  it('has no dots in message keys', () => {
    const walk = (value: unknown, path = ''): string[] => {
      if (!value || typeof value !== 'object') return [];
      return Object.entries(value).flatMap(([key, child]) => [
        ...(key.includes('.') ? [`${path}${key}`] : []),
        ...walk(child, `${path}${key}.`),
      ]);
    };
    expect(walk(ptMessages)).toEqual([]);
  });

  it('has a label key for every license code', () => {
    const labels = (ptMessages as {Licenses: Record<string, string>}).Licenses;
    for (const license of LICENSES) {
      expect(labels[LICENSE_LABEL_KEYS[license]]).toBeTruthy();
    }
  });
});
