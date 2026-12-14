import 'server-only';

import {notFound} from 'next/navigation';
import {cache} from 'react';
import {getPathname, redirect} from '@/i18n/navigation';
import type {AppLocale} from '@/i18n/routing';
import type {AppRole, ContentLanguage} from '@/lib/types';
import {createClient} from '@/lib/supabase/server';

export interface ProfileRecord {
  id: string;
  user_id: string | null;
  username: string;
  display_name: string;
  avatar_url: string | null;
  bio: string | null;
  location: string | null;
  affiliation: string | null;
  research_interests: string[];
  github_url: string | null;
  website_url: string | null;
  linkedin_url: string | null;
  is_demo: boolean;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export const getSessionContext = cache(async () => {
  const supabase = await createClient();
  const {
    data: {user},
  } = await supabase.auth.getUser();

  if (!user) {
    return {supabase, user: null, profile: null, role: null as AppRole | null};
  }

  const {data: profile} = await supabase
    .from('profiles')
    .select(
      'id, user_id, username, display_name, avatar_url, bio, location, affiliation, research_interests, github_url, website_url, linkedin_url, is_demo, created_at, updated_at, deleted_at',
    )
    .eq('user_id', user.id)
    .maybeSingle();

  if (!profile) {
    return {supabase, user, profile: null, role: null as AppRole | null};
  }

  const {data: roleRow} = await supabase
    .from('user_roles')
    .select('role')
    .eq('profile_id', profile.id)
    .maybeSingle();

  const role = (roleRow?.role as AppRole | undefined) ?? 'member';

  return {
    supabase,
    user,
    profile: profile as ProfileRecord,
    role,
  };
});

type LocalizedHref = Parameters<typeof getPathname>[0]['href'];

export function redirectToLogin(locale: AppLocale, href: LocalizedHref): never {
  return redirect({
    href: {
      pathname: '/login',
      query: {next: getPathname({locale, href})},
    },
    locale,
  });
}

export async function requireProfile(locale: AppLocale, href: LocalizedHref) {
  const context = await getSessionContext();
  if (!context.user || !context.profile) {
    redirectToLogin(locale, href);
  }
  return {
    ...context,
    user: context.user,
    profile: context.profile,
    role: context.role ?? ('member' as AppRole),
  };
}

export async function requireStaff(locale: AppLocale, href: LocalizedHref) {
  const context = await requireProfile(locale, href);
  if (context.role !== 'moderator' && context.role !== 'admin') {
    notFound();
  }
  return context;
}

export async function requireAdmin(locale: AppLocale, href: LocalizedHref) {
  const context = await requireProfile(locale, href);
  if (context.role !== 'admin') {
    notFound();
  }
  return context;
}

export async function getCurrentUserOrNull() {
  const supabase = await createClient();
  const {
    data: {user},
  } = await supabase.auth.getUser();
  return user;
}

export function isStaffRole(role: AppRole | null | undefined) {
  return role === 'moderator' || role === 'admin';
}

export function isContentLanguage(value: string): value is ContentLanguage {
  return value === 'pt-BR' || value === 'en';
}
