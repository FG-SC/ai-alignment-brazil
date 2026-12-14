import {slugify} from './slug';

const ESCAPE_RE = /([&%_$#])/g;

function escapeBibTeX(value: string) {
  return value.replace(/\\/g, '').replace(/[{}]/g, '').replace(ESCAPE_RE, '\\$1');
}

function citationKey(options: {
  authors: string[];
  title: string;
  year: number;
  extra?: string;
}) {
  const firstAuthor = options.authors[0] || 'anon';
  const surname = firstAuthor.split(/\s+/).filter(Boolean).pop() || 'anon';
  const titleWord = slugify(options.title).split('-')[0] || 'work';
  const suffix = options.extra ? slugify(options.extra).replace(/-/g, '') : '';
  const key = `${slugify(surname).replace(/-/g, '')}${options.year}${titleWord}${suffix}`;
  return /^[A-Za-z]/.test(key) ? key : `ref${key}`;
}

export interface ArticleCitationInput {
  title: string;
  authors: string[];
  publishedAt: string | null;
  url: string;
  siteName: string;
  language: string;
  license: string;
}

export function buildArticleBibTeX(input: ArticleCitationInput) {
  const year = new Date(input.publishedAt || Date.now()).getFullYear();
  const key = citationKey({authors: input.authors, title: input.title, year});
  const fields = [
    `author = {${input.authors.map(escapeBibTeX).join(' and ')}}`,
    `title = {${escapeBibTeX(input.title)}}`,
    `journal = {${escapeBibTeX(input.siteName)}}`,
    `year = {${year}}`,
    `url = {${input.url}}`,
    `urldate = {${new Date().toISOString().slice(0, 10)}}`,
    `note = {${escapeBibTeX(input.license)}; ${escapeBibTeX(input.language)}}`,
  ];

  return `@article{${key},\n  ${fields.join(',\n  ')}\n}`;
}

export interface ExperimentCitationInput {
  title: string;
  authors: string[];
  publishedAt: string | null;
  url: string;
  siteName: string;
  version: number | null;
  repositoryUrl?: string | null;
  commitHash?: string | null;
  license: string;
}

export function buildExperimentBibTeX(input: ExperimentCitationInput) {
  const year = new Date(input.publishedAt || Date.now()).getFullYear();
  const key = citationKey({
    authors: input.authors,
    title: input.title,
    year,
    extra: input.version ? `v${input.version}` : undefined,
  });
  const noteParts = [input.license];
  if (input.version) noteParts.push(`version ${input.version}`);
  if (input.commitHash) noteParts.push(`commit ${input.commitHash}`);

  const fields = [
    `author = {${input.authors.map(escapeBibTeX).join(' and ')}}`,
    `title = {${escapeBibTeX(input.title)}}`,
    `howpublished = {${escapeBibTeX(input.siteName)} (research experiment)}`,
    `year = {${year}}`,
    `url = {${input.url}}`,
    `urldate = {${new Date().toISOString().slice(0, 10)}}`,
    `note = {${escapeBibTeX(noteParts.join('; '))}}`,
  ];

  if (input.repositoryUrl) {
    fields.push(`repository = {${input.repositoryUrl}}`);
  }

  return `@misc{${key},\n  ${fields.join(',\n  ')}\n}`;
}
