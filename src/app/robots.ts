import type {MetadataRoute} from 'next';
import {getPublicSiteUrl} from '@/lib/supabase/config';

export default function robots(): MetadataRoute.Robots {
  const origin = getPublicSiteUrl();
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: ['/admin', '/settings', '/auth', '/api'],
    },
    sitemap: `${origin}/sitemap.xml`,
    host: origin,
  };
}
