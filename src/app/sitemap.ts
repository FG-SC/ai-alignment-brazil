import type {MetadataRoute} from 'next';
import {createClient} from '@supabase/supabase-js';
import {getPathname} from '@/i18n/navigation';
import {routing, type AppLocale} from '@/i18n/routing';
import {
  getPublicSiteUrl,
  getSupabasePublicConfig,
} from '@/lib/supabase/config';

// Generated on demand so newly published (or newly approved) content is
// reflected immediately and pending/draft items can never linger from a build.
export const dynamic = 'force-dynamic';

interface PublicCardRow {
  id: string;
  slug: string;
  kind: 'article' | 'experiment';
}

const staticRoutes = [
  '/',
  '/articles',
  '/experiments',
  '/guidelines',
  '/privacy',
  '/terms',
] as const;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const origin = getPublicSiteUrl();
  const {url, anonKey} = getSupabasePublicConfig();

  const entries: MetadataRoute.Sitemap = [];

  for (const route of staticRoutes) {
    for (const locale of routing.locales) {
      entries.push({
        url: `${origin}${getPathname({locale, href: route})}`,
        lastModified: new Date(),
        changeFrequency: route === '/' ? 'daily' : 'weekly',
        priority: route === '/' ? 1 : 0.6,
        alternates: {
          languages: Object.fromEntries(
            routing.locales.map((alternateLocale) => [
              alternateLocale,
              `${origin}${getPathname({locale: alternateLocale, href: route})}`,
            ]),
          ),
        },
      });
    }
  }

  try {
    const supabase = createClient(url, anonKey);
    const {data, error} = await supabase.rpc('public_post_cards', {
      p_limit: 50,
      p_offset: 0,
      p_sort: 'recent',
    });
    if (error) throw error;

    for (const post of (data ?? []) as PublicCardRow[]) {
      for (const locale of routing.locales as readonly AppLocale[]) {
        const href =
          post.kind === 'experiment'
            ? ({
                pathname: '/experiments/[slug]',
                params: {slug: post.slug},
              } as const)
            : ({
                pathname: '/articles/[slug]',
                params: {slug: post.slug},
              } as const);
        entries.push({
          url: `${origin}${getPathname({locale, href})}`,
          lastModified: new Date(),
          changeFrequency: 'monthly',
          priority: 0.7,
          alternates: {
            languages: Object.fromEntries(
              routing.locales.map((alternateLocale) => [
                alternateLocale,
                `${origin}${getPathname({locale: alternateLocale, href})}`,
              ]),
            ),
          },
        });
      }
    }
  } catch (error) {
    console.error('Sitemap content query failed:', error);
  }

  return entries;
}
