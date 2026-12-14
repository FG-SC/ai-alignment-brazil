import 'server-only';

import {headers} from 'next/headers';
import {getPublicSiteUrl} from '@/lib/supabase/config';

/**
 * Absolute origin used for auth email redirects. Prefer the configured public
 * URL; fall back to request headers for previews/local development.
 */
export async function getSiteOrigin() {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (configured) return configured.replace(/\/+$/, '');

  const headerStore = await headers();
  const host = headerStore.get('x-forwarded-host') || headerStore.get('host');
  const proto = headerStore.get('x-forwarded-proto') || 'https';
  if (host) return `${proto}://${host}`;
  return getPublicSiteUrl();
}

export async function buildAuthCallbackUrl(nextPath: string) {
  const origin = await getSiteOrigin();
  const url = new URL('/auth/callback', origin);
  url.searchParams.set('next', nextPath);
  return url.toString();
}
