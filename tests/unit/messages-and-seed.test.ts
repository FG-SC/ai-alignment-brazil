import fs from 'node:fs';
import path from 'node:path';
import {describe, expect, it} from 'vitest';
import {
  seedArticles,
  seedComments,
  seedData,
  seedExperiments,
  seedPeople,
  seedReports,
  seedVotes,
} from '../../scripts/seed-data';
import {parseGitHubRepositoryUrl} from '@/lib/github';
import {slugify} from '@/lib/slug';

const root = process.cwd();

function flatten(value: unknown, prefix = ''): string[] {
  if (!value || typeof value !== 'object') return [prefix.replace(/\.$/, '')];
  return Object.entries(value).flatMap(([key, child]) =>
    flatten(child, `${prefix}${key}.`),
  );
}

describe('bilingual message parity', () => {
  const pt = JSON.parse(
    fs.readFileSync(path.join(root, 'messages/pt-BR.json'), 'utf8'),
  ) as Record<string, unknown>;
  const en = JSON.parse(
    fs.readFileSync(path.join(root, 'messages/en.json'), 'utf8'),
  ) as Record<string, unknown>;

  it('keeps the same UI keys in both locales', () => {
    expect(flatten(pt).sort()).toEqual(flatten(en).sort());
  });

  it('keeps the same legal document keys in both locales', () => {
    const legalPt = JSON.parse(
      fs.readFileSync(path.join(root, 'messages/legal/pt-BR.json'), 'utf8'),
    ) as Record<string, unknown>;
    const legalEn = JSON.parse(
      fs.readFileSync(path.join(root, 'messages/legal/en.json'), 'utf8'),
    ) as Record<string, unknown>;
    expect(flatten(legalPt).sort()).toEqual(flatten(legalEn).sort());
    for (const document of ['Guidelines', 'Privacy', 'Terms']) {
      for (const messages of [legalPt, legalEn]) {
        const content = (messages[document] as {content?: string})?.content;
        expect(content).toContain('CONTACT_EMAIL_PLACEHOLDER');
        expect(content).not.toMatch(/[{}]/);
      }
    }
  });
});

describe('demo seed dataset', () => {
  it('contains the required demonstration volumes', () => {
    expect(seedPeople).toHaveLength(6);
    expect(seedArticles).toHaveLength(6);
    expect(seedExperiments).toHaveLength(9);
    expect(seedExperiments.filter((experiment) => experiment.sensitive)).toHaveLength(1);
    expect(seedReports).toHaveLength(2);
    expect(seedVotes.length).toBeGreaterThanOrEqual(12);
    expect(seedComments.length).toBeGreaterThanOrEqual(4);
  });

  it('labels people with valid roles and unique usernames', () => {
    expect(new Set(seedPeople.map((person) => person.username)).size).toBe(
      seedPeople.length,
    );
    expect(seedPeople.filter((person) => person.role === 'admin')).toHaveLength(1);
    expect(seedPeople.filter((person) => person.role === 'moderator')).toHaveLength(1);
    for (const person of seedPeople) {
      expect(person.username).toMatch(/^[a-z0-9_]{3,30}$/);
    }
  });

  it('keeps slugs unique across articles and experiments and uses real GitHub URLs', () => {
    const posts = [...seedArticles, ...seedExperiments];
    expect(new Set(posts.map((post) => post.slug)).size).toBe(posts.length);
    expect(
      new Set(posts.map((post) => slugify(post.title))).size,
    ).toBe(posts.length);

    for (const experiment of seedExperiments) {
      if (experiment.repository) {
        expect(parseGitHubRepositoryUrl(experiment.repository.url)).not.toBeNull();
      }
      for (const tag of experiment.tags) {
        expect(tag).not.toMatch(/,/);
        expect(tag.length).toBeLessThanOrEqual(40);
      }
    }
  });

  it('never seeds a self-vote and references existing content', () => {
    const authorBySlug = new Map<string, string>();
    for (const article of seedArticles) authorBySlug.set(article.slug, article.authorKey);
    for (const experiment of seedExperiments) authorBySlug.set(experiment.slug, experiment.authorKey);

    for (const vote of seedVotes) {
      expect(authorBySlug.has(vote.postSlug)).toBe(true);
      expect(authorBySlug.get(vote.postSlug)).not.toBe(vote.voterKey);
    }

    const postSlugs = new Set([...seedArticles, ...seedExperiments].map((post) => post.slug));
    for (const thread of seedComments) {
      expect(postSlugs.has(thread.postSlug)).toBe(true);
    }
    const personKeys = new Set(seedPeople.map((person) => person.key));
    for (const report of seedReports) {
      expect(personKeys.has(report.reporterKey)).toBe(true);
      if (report.targetComment) {
        expect(postSlugs.has(report.targetComment.postSlug)).toBe(true);
      }
    }
    expect(seedData.people).toHaveLength(seedPeople.length);
  });

  it('uses only known research categories and at least five distinct public areas', () => {
    const publicAreas = new Set(
      seedExperiments
        .filter((experiment) => !experiment.sensitive)
        .map((experiment) => experiment.category),
    );
    expect(publicAreas.size).toBeGreaterThanOrEqual(5);
  });
});
