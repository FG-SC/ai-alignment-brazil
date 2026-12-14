'use server';

import {getTranslations} from 'next-intl/server';
import {revalidatePath} from 'next/cache';
import {redirect} from 'next/navigation';
import {getPathname} from '@/i18n/navigation';
import {routing, type AppLocale} from '@/i18n/routing';
import type {ActionState} from '@/lib/action-state';
import {getSessionContext} from '@/lib/auth';
import {detectRasterImage} from '@/lib/images';
import {splitListInput} from '@/lib/slug';
import {createAdminClient} from '@/lib/supabase/admin';
import {
  fieldErrorsFromZod,
  profileSchema,
  validateStringList,
} from '@/lib/validation';

function resolveLocale(locale: string): AppLocale {
  return routing.locales.includes(locale as AppLocale)
    ? (locale as AppLocale)
    : routing.defaultLocale;
}

export async function updateProfileAction(
  locale: string,
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const safeLocale = resolveLocale(locale);
  const [tErrors, tValidation, tProfile] = await Promise.all([
    getTranslations({locale: safeLocale, namespace: 'Errors'}),
    getTranslations({locale: safeLocale, namespace: 'Validation'}),
    getTranslations({locale: safeLocale, namespace: 'Settings.profile'}),
  ]);

  const parsed = profileSchema.safeParse({
    display_name: String(formData.get('display_name') ?? ''),
    username: String(formData.get('username') ?? ''),
    bio: String(formData.get('bio') ?? ''),
    location: String(formData.get('location') ?? ''),
    affiliation: String(formData.get('affiliation') ?? ''),
    github_url: String(formData.get('github_url') ?? ''),
    website_url: String(formData.get('website_url') ?? ''),
    linkedin_url: String(formData.get('linkedin_url') ?? ''),
  });

  if (!parsed.success) {
    return {
      ok: false,
      error: tErrors('invalidFields'),
      fieldErrors: fieldErrorsFromZod(parsed.error, (key) => tValidation(key)),
    };
  }

  const interestsResult = validateStringList(
    splitListInput(String(formData.get('research_interests') ?? '')),
    {
      maxItems: 15,
      maxItemLength: 80,
      tooManyKey: 'interestsMax',
      tooLongKey: 'interestTooLong',
      translate: (key) => tValidation(key),
    },
  );
  if ('error' in interestsResult) {
    return {
      ok: false,
      fieldErrors: {research_interests: interestsResult.error},
    };
  }
  const researchInterests =
    'items' in interestsResult ? interestsResult.items : [];

  const {supabase, user, profile} = await getSessionContext();
  if (!user || !profile) return {ok: false, error: tErrors('authRequired')};

  let avatarUrl: string | undefined;
  const avatar = formData.get('avatar');
  if (avatar instanceof File && avatar.size > 0) {
    if (avatar.size > 2 * 1024 * 1024) {
      return {ok: false, fieldErrors: {avatar: tErrors('fileTooLarge')}};
    }
    const buffer = new Uint8Array(await avatar.arrayBuffer());
    const detected = detectRasterImage(buffer);
    if (!detected) {
      return {ok: false, fieldErrors: {avatar: tErrors('invalidFileType')}};
    }

    const path = `${user.id}/${crypto.randomUUID()}.${detected.extension}`;
    const {error: uploadError} = await supabase.storage
      .from('avatars')
      .upload(path, buffer, {
        contentType: detected.contentType,
        upsert: false,
      });
    if (uploadError) {
      return {ok: false, fieldErrors: {avatar: tErrors('uploadFailed')}};
    }
    const {
      data: {publicUrl},
    } = supabase.storage.from('avatars').getPublicUrl(path);
    avatarUrl = publicUrl;
  }

  const {error} = await supabase
    .from('profiles')
    .update({
      display_name: parsed.data.display_name,
      username: parsed.data.username,
      bio: parsed.data.bio || null,
      location: parsed.data.location || null,
      affiliation: parsed.data.affiliation || null,
      research_interests: researchInterests,
      github_url: parsed.data.github_url,
      website_url: parsed.data.website_url,
      linkedin_url: parsed.data.linkedin_url,
      ...(avatarUrl ? {avatar_url: avatarUrl} : {}),
    })
    .eq('id', profile.id);

  if (error) {
    if (error.code === '23505') {
      return {
        ok: false,
        fieldErrors: {username: tErrors('usernameTaken')},
      };
    }
    return {ok: false, error: tErrors('profileSaveFailed')};
  }

  revalidatePath('/', 'layout');
  return {ok: true, message: tProfile('saved')};
}

export async function deleteAccountAction(
  locale: string,
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const safeLocale = resolveLocale(locale);
  const [tErrors, tAccount] = await Promise.all([
    getTranslations({locale: safeLocale, namespace: 'Errors'}),
    getTranslations({locale: safeLocale, namespace: 'Settings.account'}),
  ]);

  const {supabase, user, profile, role} = await getSessionContext();
  if (!user || !profile) return {ok: false, error: tErrors('authRequired')};

  const confirmation = String(formData.get('confirm_username') ?? '').trim();
  if (confirmation !== profile.username) {
    return {ok: false, error: tAccount('deleteMismatch')};
  }

  if (role === 'admin') {
    const {count} = await supabase
      .from('user_roles')
      .select('profile_id', {count: 'exact', head: true})
      .eq('role', 'admin');
    if ((count ?? 0) <= 1) {
      return {ok: false, error: tAccount('deleteLastAdmin')};
    }
  }

  const admin = createAdminClient();

  // Remove avatar objects before the auth user disappears. Avatar folder is
  // keyed by the auth user id; content images in published contributions stay.
  try {
    const {data: files} = await admin.storage.from('avatars').list(user.id);
    if (files && files.length > 0) {
      await admin.storage
        .from('avatars')
        .remove(files.map((file) => `${user.id}/${file.name}`));
    }
  } catch {
    // Storage cleanup is best-effort; account data deletion must still proceed.
  }

  const {error} = await admin.auth.admin.deleteUser(user.id);
  if (error) {
    return {ok: false, error: tAccount('deleteFailed')};
  }

  try {
    await supabase.auth.signOut();
  } catch (signOutError) {
    // The auth user is already gone; stale cookies are still cleared by the
    // redirecting login page on the next request. Log for diagnostics only.
    console.error('Sign-out after account deletion failed:', signOutError);
  }
  revalidatePath('/', 'layout');
  redirect(
    getPathname({
      locale: safeLocale,
      href: {pathname: '/login', query: {deleted: '1'}},
    }),
  );
}
