export const LANGUAGES = ['pt-BR', 'en'] as const;
export type ContentLanguage = (typeof LANGUAGES)[number];

export const RESEARCH_CATEGORIES = [
  'mechanistic_interpretability',
  'scalable_oversight',
  'rlhf_preference_learning',
  'constitutional_ai',
  'reward_hacking',
  'deceptive_alignment',
  'adversarial_robustness',
  'evaluations_benchmarking',
  'corrigibility',
  'governance_policy',
  'multi_agent_alignment',
  'self_improvement',
  'ai_control',
  'emergent_behavior',
  'other',
] as const;
export type ResearchCategory = (typeof RESEARCH_CATEGORIES)[number];

export const EXPERIMENT_STAGES = [
  'proposed',
  'in_progress',
  'published',
  'archived',
] as const;
export type ExperimentStage = (typeof EXPERIMENT_STAGES)[number];

export const POST_KINDS = ['article', 'experiment', 'discussion'] as const;
export type PostKind = (typeof POST_KINDS)[number];

export const POST_STATUSES = ['draft', 'published', 'archived'] as const;
export type PostStatus = (typeof POST_STATUSES)[number];

export const POST_MODERATION_STATES = ['visible', 'hidden', 'removed'] as const;
export type PostModeration = (typeof POST_MODERATION_STATES)[number];

export const COMMENT_STATUSES = ['visible', 'hidden', 'removed'] as const;
export type CommentStatus = (typeof COMMENT_STATUSES)[number];

export const LICENSES = [
  'CC-BY-4.0',
  'CC-BY-SA-4.0',
  'CC0-1.0',
  'MIT',
  'Apache-2.0',
  'all-rights-reserved',
] as const;
export type LicenseCode = (typeof LICENSES)[number];

// next-intl message keys cannot contain dots; license codes are kept stable for
// storage/API use while UI labels resolve through these message keys.
export const LICENSE_LABEL_KEYS: Record<LicenseCode, string> = {
  'CC-BY-4.0': 'ccBy40',
  'CC-BY-SA-4.0': 'ccBySa40',
  'CC0-1.0': 'cc0',
  MIT: 'mit',
  'Apache-2.0': 'apache20',
  'all-rights-reserved': 'allRightsReserved',
};

export const APP_ROLES = ['member', 'moderator', 'admin'] as const;
export type AppRole = (typeof APP_ROLES)[number];

export const REPORT_REASONS = [
  'spam',
  'harassment',
  'misinformation',
  'safety',
  'copyright',
  'other',
] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];

export const REPORT_STATUSES = ['open', 'resolved', 'dismissed'] as const;
export type ReportStatus = (typeof REPORT_STATUSES)[number];

export interface AuthorRef {
  id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
  deleted_at?: string | null;
}

export interface TagRef {
  slug: string;
  name: string;
}

export interface PostCardData {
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
  tags: TagRef[];
  article?: {
    subtitle: string;
    reading_minutes: number;
    cover_image_url?: string | null;
  } | null;
  experiment?: {
    summary: string;
    category: ResearchCategory;
    stage: ExperimentStage;
    sensitive?: boolean;
  } | null;
}

export interface RepositoryInfo {
  id?: string;
  url: string;
  owner: string;
  repo_name: string;
  branch: string | null;
  commit_hash: string | null;
  description: string | null;
  language: string | null;
  stars: number | null;
  license: string | null;
  repo_updated_at: string | null;
  fetched_at: string | null;
}

export interface CommentWithAuthor {
  id: string;
  post_id: string;
  parent_id: string | null;
  depth: number;
  body: string;
  status: CommentStatus;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
  author: AuthorRef;
  replies?: CommentWithAuthor[];
}
