import {z} from 'zod';
import {
  LANGUAGES,
  LICENSES,
  REPORT_REASONS,
  RESEARCH_CATEGORIES,
  EXPERIMENT_STAGES,
} from '@/lib/types';

export function isHttpsUrl(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && Boolean(url.hostname);
  } catch {
    return false;
  }
}

export function isGitHubProfileUrl(value: string) {
  if (!isHttpsUrl(value)) return false;
  try {
    const url = new URL(value);
    const segments = url.pathname.split('/').filter(Boolean);
    return (
      url.hostname.toLowerCase() === 'github.com' &&
      segments.length >= 1 &&
      !url.search &&
      !url.hash
    );
  } catch {
    return false;
  }
}

export function isLinkedInUrl(value: string) {
  if (!isHttpsUrl(value)) return false;
  try {
    const url = new URL(value);
    return (
      /(^|\.)linkedin\.com$/i.test(url.hostname) &&
      !url.username &&
      !url.password
    );
  } catch {
    return false;
  }
}

const emailField = z
  .string()
  .trim()
  .max(254, {error: 'emailInvalid'})
  .regex(/^[^\s@]+@[^\s@]+\.[^\s@]+$/, {error: 'emailInvalid'});

const passwordField = z
  .string()
  .min(8, {error: 'passwordMin'})
  .max(72, {error: 'passwordMax'});

const displayNameField = z
  .string()
  .trim()
  .min(2, {error: 'displayNameMin'})
  .max(80, {error: 'displayNameMax'});

const usernameField = z
  .string()
  .trim()
  .regex(/^[a-z0-9_]{3,30}$/i, {error: 'usernameInvalid'})
  .transform((value) => value.toLowerCase());

const optionalUrlField = (messageKey: string, maxLength = 300) =>
  z
    .string()
    .trim()
    .max(maxLength, {error: 'urlTooLong'})
    .refine((value) => value === '' || isHttpsUrl(value), {
      error: messageKey,
    })
    .transform((value) => (value === '' ? null : value));

export const signInSchema = z.object({
  email: emailField,
  password: z
    .string()
    .min(1, {error: 'passwordMin'})
    .max(72, {error: 'passwordMax'}),
});

export const signUpSchema = z.object({
  display_name: displayNameField,
  username: usernameField,
  email: emailField,
  password: passwordField,
});

export const emailOnlySchema = z.object({
  email: emailField,
});

export const resetPasswordSchema = z.object({
  password: passwordField,
});

export const profileSchema = z.object({
  display_name: displayNameField,
  username: usernameField,
  bio: z.string().trim().max(600, {error: 'bioMax'}),
  location: z.string().trim().max(120, {error: 'locationMax'}),
  affiliation: z.string().trim().max(160, {error: 'affiliationMax'}),
  github_url: optionalUrlField('urlInvalid').refine(
    (value) => !value || isGitHubProfileUrl(value),
    {error: 'urlInvalid'},
  ),
  website_url: optionalUrlField('urlInvalid'),
  linkedin_url: optionalUrlField('urlInvalid').refine(
    (value) => !value || isLinkedInUrl(value),
    {error: 'urlInvalid'},
  ),
});

export const articleBaseSchema = z.object({
  title: z
    .string()
    .trim()
    .min(3, {error: 'titleMin'})
    .max(200, {error: 'titleMax'}),
  subtitle: z.string().trim().max(300, {error: 'subtitleMax'}),
  language: z.enum(LANGUAGES, {error: 'languageInvalid'}),
  license: z.enum(LICENSES, {error: 'licenseInvalid'}),
  cover_image_url: optionalUrlField('coverUrlInvalid', 500),
  content_markdown: z.string(),
});

export const articlePublishSchema = articleBaseSchema.superRefine((data, ctx) => {
  if (!data.content_markdown.trim()) {
    ctx.addIssue({
      code: 'custom',
      path: ['content_markdown'],
      message: 'contentRequired',
    });
  }
});

export const experimentBaseSchema = z.object({
  title: z
    .string()
    .trim()
    .min(3, {error: 'titleMin'})
    .max(200, {error: 'titleMax'}),
  summary: z.string().trim().max(600, {error: 'summaryMax'}),
  language: z.enum(LANGUAGES, {error: 'languageInvalid'}),
  category: z.enum(RESEARCH_CATEGORIES, {error: 'categoryInvalid'}),
  stage: z.enum(EXPERIMENT_STAGES, {error: 'stageInvalid'}),
  license: z.enum(LICENSES, {error: 'licenseInvalid'}),
  research_question: z.string().trim(),
  hypothesis: z.string().trim(),
  methodology: z.string(),
  results: z.string(),
  conclusions: z.string(),
  limitations: z.string(),
  future_directions: z.string(),
  installation_markdown: z.string(),
  branch: z.string().trim().max(100, {error: 'branchInvalid'}),
  commit_hash: z.string().trim().max(40, {error: 'commitInvalid'}),
  repository_url: z.string().trim().max(500, {error: 'repoUrlInvalid'}),
});

const experimentRequiredFields: Array<
  [
    keyof Omit<
      z.infer<typeof experimentBaseSchema>,
      'language' | 'category' | 'stage' | 'license' | 'branch' | 'commit_hash' | 'repository_url'
    >,
    string,
  ]
> = [
  ['summary', 'summaryRequired'],
  ['research_question', 'researchQuestionRequired'],
  ['hypothesis', 'hypothesisRequired'],
  ['methodology', 'methodologyRequired'],
  ['results', 'resultsRequired'],
  ['conclusions', 'conclusionsRequired'],
  ['limitations', 'limitationsRequired'],
  ['future_directions', 'futureDirectionsRequired'],
];

export const experimentPublishSchema = experimentBaseSchema.superRefine(
  (data, ctx) => {
    for (const [field, message] of experimentRequiredFields) {
      if (!String(data[field] ?? '').trim()) {
        ctx.addIssue({
          code: 'custom',
          path: [field],
          message,
        });
      }
    }
  },
);

export const commentSchema = z.object({
  body: z
    .string()
    .trim()
    .min(1, {error: 'commentRequired'})
    .max(5000, {error: 'commentMax'}),
});

export const reportSchema = z.object({
  reason: z.enum(REPORT_REASONS, {error: 'reportReasonInvalid'}),
  details: z.string().trim().max(1200, {error: 'reportDetailsMax'}),
});

export type FieldErrors = Record<string, string>;

export function fieldErrorsFromZod(
  error: z.ZodError,
  translate: (key: string) => string,
): FieldErrors {
  const errors: FieldErrors = {};
  for (const issue of error.issues) {
    const field = String(issue.path[0] ?? 'form');
    if (!errors[field]) errors[field] = translate(issue.message);
  }
  return errors;
}

export function validateStringList(
  items: string[],
  options: {
    maxItems: number;
    maxItemLength: number;
    tooManyKey: string;
    tooLongKey: string;
    translate: (key: string) => string;
  },
): {error: string} | {items: string[]} {
  const result: string[] = [];
  const seen = new Set<string>();
  for (const raw of items) {
    const item = raw.replace(/\s+/g, ' ').trim();
    if (!item) continue;
    if (item.length > options.maxItemLength) {
      return {error: options.translate(options.tooLongKey)};
    }
    const key = item.toLocaleLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      result.push(item);
    }
  }
  if (result.length > options.maxItems) {
    return {error: options.translate(options.tooManyKey)};
  }
  return {items: result};
}
