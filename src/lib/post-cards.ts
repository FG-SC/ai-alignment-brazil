import 'server-only';

import type {
  AuthorRef,
  ContentLanguage,
  ExperimentStage,
  PostCardData,
  PostKind,
  ResearchCategory,
  TagRef,
} from '@/lib/types';

export const POST_CARD_SELECT = `
  id,
  slug,
  kind,
  title,
  language,
  published_at,
  upvote_count,
  downvote_count,
  comment_count,
  is_demo,
  is_featured,
  author:profiles!posts_author_id_fkey(id, username, display_name, avatar_url, deleted_at),
  post_tags(tag:tags(slug, name)),
  article:articles(subtitle, reading_minutes, cover_image_url),
  experiment:experiments(summary, category, stage, sensitive)
`;

function firstRelation<T>(value: T | T[] | null | undefined): T | null {
  if (Array.isArray(value)) return value[0] ?? null;
  return value ?? null;
}

interface RawPostCard {
  id: string;
  slug: string;
  kind: PostKind;
  title: string;
  language: ContentLanguage;
  published_at: string | null;
  upvote_count: number;
  downvote_count: number;
  comment_count: number;
  is_demo: boolean;
  is_featured: boolean;
  author: AuthorRef | AuthorRef[] | null;
  post_tags: Array<{tag: TagRef | TagRef[] | null}> | null;
  article:
    | {
        subtitle?: string;
        reading_minutes?: number;
        cover_image_url?: string | null;
      }
    | Array<{
        subtitle?: string;
        reading_minutes?: number;
        cover_image_url?: string | null;
      }>
    | null;
  experiment:
    | {
        summary?: string;
        category?: ResearchCategory;
        stage?: ExperimentStage;
        sensitive?: boolean;
      }
    | Array<{
        summary?: string;
        category?: ResearchCategory;
        stage?: ExperimentStage;
        sensitive?: boolean;
      }>
    | null;
}

export function mapPostCard(row: RawPostCard): PostCardData {
  const author = firstRelation(row.author);
  const article = firstRelation(row.article);
  const experiment = firstRelation(row.experiment);

  if (!author) {
    throw new Error(`Post ${row.id} is missing its author profile`);
  }

  return {
    id: row.id,
    slug: row.slug,
    kind: row.kind,
    title: row.title,
    language: row.language,
    published_at: row.published_at,
    upvote_count: row.upvote_count,
    downvote_count: row.downvote_count,
    comment_count: row.comment_count,
    is_demo: row.is_demo,
    is_featured: row.is_featured,
    author,
    tags: (row.post_tags ?? [])
      .map((postTag) => firstRelation(postTag.tag))
      .filter((tag): tag is TagRef => Boolean(tag)),
    article: article
      ? {
          subtitle: article.subtitle ?? '',
          reading_minutes: article.reading_minutes ?? 0,
          cover_image_url: article.cover_image_url ?? null,
        }
      : null,
    experiment: experiment
      ? {
          summary: experiment.summary ?? '',
          category: experiment.category ?? 'other',
          stage: experiment.stage ?? 'proposed',
          sensitive: experiment.sensitive ?? false,
        }
      : null,
  };
}

export function mapPostCards(rows: RawPostCard[] | null): PostCardData[] {
  return (rows ?? []).map(mapPostCard);
}

export function normalizeRelated<T>(value: T | T[] | null | undefined): T | null {
  return firstRelation(value);
}

export interface PublicPostCardRow {
  id: string;
  slug: string;
  kind: PostKind;
  title: string;
  language: ContentLanguage;
  published_at: string | null;
  upvote_count: number;
  downvote_count: number;
  comment_count: number;
  is_demo: boolean;
  is_featured: boolean;
  author: AuthorRef;
  tags: TagRef[] | null;
  article: {
    subtitle: string;
    reading_minutes: number;
    cover_image_url: string | null;
  } | null;
  experiment: {
    summary: string;
    category: ResearchCategory;
    stage: ExperimentStage;
    sensitive: boolean;
  } | null;
  total_count: number | string;
}

export function mapPublicPostCard(row: PublicPostCardRow): PostCardData {
  return {
    id: row.id,
    slug: row.slug,
    kind: row.kind,
    title: row.title,
    language: row.language,
    published_at: row.published_at,
    upvote_count: row.upvote_count,
    downvote_count: row.downvote_count,
    comment_count: row.comment_count,
    is_demo: row.is_demo,
    is_featured: row.is_featured,
    author: row.author,
    tags: row.tags ?? [],
    article: row.article
      ? {
          subtitle: row.article.subtitle ?? '',
          reading_minutes: row.article.reading_minutes ?? 0,
          cover_image_url: row.article.cover_image_url ?? null,
        }
      : null,
    experiment: row.experiment
      ? {
          summary: row.experiment.summary ?? '',
          category: row.experiment.category ?? 'other',
          stage: row.experiment.stage ?? 'proposed',
          sensitive: row.experiment.sensitive ?? false,
        }
      : null,
  };
}

export function mapPublicPostCards(rows: PublicPostCardRow[] | null) {
  const cards = (rows ?? []).map(mapPublicPostCard);
  const total = rows && rows.length > 0 ? Number(rows[0].total_count) : 0;
  return {cards, total};
}
