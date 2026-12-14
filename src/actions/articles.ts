'use server';

import {getTranslations} from 'next-intl/server';
import {revalidatePath} from 'next/cache';
import {redirect} from 'next/navigation';
import {getPathname} from '@/i18n/navigation';
import {routing, type AppLocale} from '@/i18n/routing';
import type {ActionState} from '@/lib/action-state';
import {getSessionContext} from '@/lib/auth';
import {readingMinutes} from '@/lib/format';
import {MAX_TAGS_PER_POST} from '@/lib/site';
import {cleanTags} from '@/lib/slug';
import {
  articleBaseSchema,
  articlePublishSchema,
  fieldErrorsFromZod,
} from '@/lib/validation';

interface ExistingArticle {
  id: string;
  slug: string;
  author_id: string;
  status: 'draft' | 'published' | 'archived';
}

function resolveLocale(locale: string): AppLocale {
  return routing.locales.includes(locale as AppLocale)
    ? (locale as AppLocale)
    : routing.defaultLocale;
}

export async function saveArticleAction(
  locale: string,
  articleId: string | null,
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const safeLocale = resolveLocale(locale);
  const [tErrors, tValidation] = await Promise.all([
    getTranslations({locale: safeLocale, namespace: 'Errors'}),
    getTranslations({locale: safeLocale, namespace: 'Validation'}),
  ]);

  const intent = formData.get('intent') === 'publish' ? 'publish' : 'draft';
  const raw = {
    title: String(formData.get('title') ?? ''),
    subtitle: String(formData.get('subtitle') ?? ''),
    language: String(formData.get('language') ?? ''),
    license: String(formData.get('license') ?? ''),
    cover_image_url: String(formData.get('cover_image_url') ?? ''),
    content_markdown: String(formData.get('content_markdown') ?? ''),
  };

  const schema = intent === 'publish' ? articlePublishSchema : articleBaseSchema;
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false,
      error: tErrors('invalidFields'),
      fieldErrors: fieldErrorsFromZod(parsed.error, (key) => tValidation(key)),
    };
  }

  const tags = cleanTags(String(formData.get('tags') ?? ''));
  if (tags.length > MAX_TAGS_PER_POST) {
    return {
      ok: false,
      fieldErrors: {tags: tValidation('tagsMax')},
    };
  }
  if (tags.some((tag) => tag.name.length > 40)) {
    return {ok: false, fieldErrors: {tags: tValidation('tagNameMax')}};
  }

  const experimentIds = Array.from(
    new Set(
      formData
        .getAll('experiment_ids')
        .filter((value): value is string => typeof value === 'string' && Boolean(value)),
    ),
  );
  if (experimentIds.length > 12) {
    return {
      ok: false,
      fieldErrors: {experiment_ids: tValidation('experimentsMax')},
    };
  }

  const {supabase, profile} = await getSessionContext();
  if (!profile) return {ok: false, error: tErrors('authRequired')};

  let existing: ExistingArticle | null = null;

  if (articleId) {
    const {data} = await supabase
      .from('posts')
      .select('id, slug, author_id, status')
      .eq('id', articleId)
      .eq('kind', 'article')
      .maybeSingle();

    if (!data) {
      return {ok: false, error: tErrors('notFound')};
    }
    if (data.author_id !== profile.id) {
      return {ok: false, error: tErrors('notAuthorized')};
    }
    existing = data as ExistingArticle;
  }

  if (experimentIds.length > 0) {
    const {data: accessible, error: accessibleError} = await supabase
      .from('posts')
      .select('id')
      .eq('kind', 'experiment')
      .in('id', experimentIds);
    if (
      accessibleError ||
      (accessible?.length ?? 0) !== experimentIds.length
    ) {
      return {
        ok: false,
        fieldErrors: {experiment_ids: tValidation('experimentLinkInvalid')},
      };
    }
  }

  let postId: string;
  let slug: string;

  if (existing) {
    postId = existing.id;
    slug = existing.slug;
    const {error} = await supabase
      .from('posts')
      .update({
        title: parsed.data.title,
        language: parsed.data.language,
      })
      .eq('id', postId);
    if (error) {
      return {ok: false, error: tErrors('articleSaveFailed')};
    }
  } else {
    const {data: allocated, error: slugError} = await supabase.rpc(
      'generate_post_slug',
      {p_kind: 'article', p_title: parsed.data.title},
    );
    if (slugError || typeof allocated !== 'string') {
      console.error('Slug allocation failed:', slugError);
      return {ok: false, error: tErrors('slugFailed')};
    }
    slug = allocated;

    const {error: postError} = await supabase
      .from('posts')
      .insert({
        kind: 'article',
        author_id: profile.id,
        slug,
        title: parsed.data.title,
        language: parsed.data.language,
        status: 'draft',
      });
    if (postError) {
      console.error('Article post insert failed:', postError);
      return {ok: false, error: tErrors('articleSaveFailed')};
    }

    // RETURNING would be checked against the SELECT policy before a draft's
    // post-insert helper can see the row; read it back in the next statement.
    const {data: inserted, error: insertedError} = await supabase
      .from('posts')
      .select('id')
      .eq('kind', 'article')
      .eq('slug', slug)
      .single();
    if (insertedError || !inserted) {
      console.error('Article post lookup failed:', insertedError);
      return {ok: false, error: tErrors('articleSaveFailed')};
    }
    postId = inserted.id;
  }

  const articlePayload = {
    subtitle: parsed.data.subtitle,
    content_markdown: parsed.data.content_markdown,
    cover_image_url: parsed.data.cover_image_url,
    license: parsed.data.license,
    reading_minutes: readingMinutes(parsed.data.content_markdown),
  };

  const {error: articleError} = existing
    ? await supabase
        .from('articles')
        .update(articlePayload)
        .eq('post_id', postId)
    : await supabase.from('articles').insert({
        post_id: postId,
        ...articlePayload,
      });

  if (articleError) {
    console.error('Article row save failed:', articleError);
    return {ok: false, error: tErrors('articleSaveFailed')};
  }

  // Replace tags with the submitted set.
  if (tags.length > 0) {
    const {error: tagError} = await supabase
      .from('tags')
      .upsert(tags, {onConflict: 'slug', ignoreDuplicates: true});
    if (tagError) {
      console.error('Tag upsert failed:', tagError);
      return {ok: false, error: tErrors('articleSaveFailed')};
    }
  }

  const {error: deleteTagsError} = await supabase
    .from('post_tags')
    .delete()
    .eq('post_id', postId);
  if (deleteTagsError) return {ok: false, error: tErrors('articleSaveFailed')};

  if (tags.length > 0) {
    const {data: tagRows, error: tagFetchError} = await supabase
      .from('tags')
      .select('id, slug')
      .in(
        'slug',
        tags.map((tag) => tag.slug),
      );
    if (tagFetchError || !tagRows) {
      return {ok: false, error: tErrors('articleSaveFailed')};
    }
    const idsBySlug = new Map(
      (tagRows as Array<{id: string; slug: string}>).map((row) => [row.slug, row.id]),
    );
    const tagLinks = tags
      .map((tag) => {
        const tagId = idsBySlug.get(tag.slug);
        return tagId ? {post_id: postId, tag_id: tagId} : null;
      })
      .filter((row): row is {post_id: string; tag_id: string} => Boolean(row));
    if (tagLinks.length > 0) {
      const {error: tagLinkError} = await supabase.from('post_tags').insert(tagLinks);
      if (tagLinkError) return {ok: false, error: tErrors('articleSaveFailed')};
    }
  }

  const {error: deleteLinksError} = await supabase
    .from('article_experiments')
    .delete()
    .eq('article_id', postId);
  if (deleteLinksError) return {ok: false, error: tErrors('articleSaveFailed')};

  if (experimentIds.length > 0) {
    const {error: linkError} = await supabase.from('article_experiments').insert(
      experimentIds.map((experimentId) => ({
        article_id: postId,
        experiment_id: experimentId,
      })),
    );
    if (linkError) return {ok: false, error: tErrors('articleSaveFailed')};
  }

  const targetStatus = intent === 'publish' ? 'published' : 'draft';
  if (!existing || existing.status !== targetStatus) {
    const {error: statusError} = await supabase
      .from('posts')
      .update({status: targetStatus})
      .eq('id', postId);
    if (statusError) {
      return {
        ok: false,
        error:
          intent === 'publish'
            ? tErrors('articleSaveFailed')
            : tErrors('articleSaveFailed'),
      };
    }
  }

  revalidatePath('/', 'layout');
  redirect(
    getPathname({
      locale: safeLocale,
      href:
        intent === 'publish'
          ? {pathname: '/articles/[slug]', params: {slug}}
          : {pathname: '/articles/[slug]/edit', params: {slug}},
    }),
  );
}

export async function archiveArticleAction(
  locale: string,
  articleId: string,
  _formData?: FormData,
) {
  const safeLocale = resolveLocale(locale);
  const {supabase, profile} = await getSessionContext();
  if (!profile) {
    redirect(getPathname({locale: safeLocale, href: '/login'}));
  }

  const {data: post} = await supabase
    .from('posts')
    .select('id, slug, author_id')
    .eq('id', articleId)
    .eq('kind', 'article')
    .maybeSingle();

  if (!post || post.author_id !== profile.id) {
    redirect(getPathname({locale: safeLocale, href: '/articles'}));
  }

  await supabase.from('posts').update({status: 'archived'}).eq('id', articleId);
  revalidatePath('/', 'layout');
  redirect(
    getPathname({
      locale: safeLocale,
      href: {pathname: '/articles/[slug]', params: {slug: post.slug}},
    }),
  );
}
