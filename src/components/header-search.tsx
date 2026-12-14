import {getTranslations} from 'next-intl/server';
import {Search} from 'lucide-react';
import {getPathname} from '@/i18n/navigation';
import type {AppLocale} from '@/i18n/routing';

export async function HeaderSearch({locale}: {locale: AppLocale}) {
  const t = await getTranslations({locale, namespace: 'Common'});
  const action = getPathname({locale, href: '/search'});

  return (
    <form action={action} method="get" role="search" className="relative w-56">
      <label htmlFor="header-search" className="sr-only">
        {t('search')}
      </label>
      <input
        id="header-search"
        type="search"
        name="q"
        placeholder={t('searchPlaceholder')}
        autoComplete="off"
        className="h-9 w-full rounded-md border border-border bg-card pl-3 pr-9 text-sm text-foreground placeholder:text-muted-foreground/70 focus-visible:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/25"
      />
      <button
        type="submit"
        aria-label={t('search')}
        className="absolute right-1 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
      >
        <Search aria-hidden="true" className="h-4 w-4" />
      </button>
    </form>
  );
}
