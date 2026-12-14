import {getSiteName} from '@/lib/supabase/config';

export const PAGE_SIZE = 9;
export const MAX_TAGS_PER_POST = 5;
export const REPOSITORY_CACHE_HOURS = 24;
export const DEMO_PASSWORD = 'DemoPass123!';

export const SITE_SECTIONS = [
  {href: '/articles', labelKey: 'articles'},
  {href: '/experiments', labelKey: 'experiments'},
  {href: '/guidelines', labelKey: 'guidelines'},
] as const;

export function siteName() {
  return getSiteName();
}

export function contactEmail() {
  return (
    process.env.NEXT_PUBLIC_CONTACT_EMAIL ||
    'contato@alinhamentobrasil.org'
  );
}
