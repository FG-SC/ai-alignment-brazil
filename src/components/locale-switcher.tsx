'use client';

import {useLocale, useTranslations} from 'next-intl';
import {usePathname, useRouter} from 'next/navigation';
import {switchLocalePath} from '@/i18n/switch-locale';
import {routing, type AppLocale} from '@/i18n/routing';
import {cn} from '@/lib/cn';

function setLocaleCookie(nextLocale: AppLocale) {
  const cookieConfig =
    typeof routing.localeCookie === 'object' ? routing.localeCookie : null;
  const cookieName = cookieConfig?.name || 'NEXT_LOCALE';
  const maxAge = cookieConfig?.maxAge ?? 60 * 60 * 24 * 365;
  const secure = window.location.protocol === 'https:' ? '; Secure' : '';
  document.cookie = `${cookieName}=${encodeURIComponent(nextLocale)}; Path=/; Max-Age=${maxAge}; SameSite=Lax${secure}`;
}

export function LocaleSwitcher({className}: {className?: string}) {
  const locale = useLocale() as AppLocale;
  const pathname = usePathname() || '/';
  const router = useRouter();
  const t = useTranslations('Nav');
  const tLanguage = useTranslations('LanguageNames');

  function changeLocale(nextLocale: AppLocale) {
    if (nextLocale === locale) return;
    setLocaleCookie(nextLocale);

    const query = window.location.search;
    const hash = window.location.hash;
    router.push(
      `${switchLocalePath(pathname, locale, nextLocale)}${query}${hash}`,
    );
  }

  return (
    <div
      role="group"
      aria-label={t('switchLanguageAria')}
      className={cn(
        'inline-flex items-center rounded-md border border-border bg-card p-0.5',
        className,
      )}
    >
      {routing.locales.map((item) => {
        const active = item === locale;
        return (
          <button
            key={item}
            type="button"
            onClick={() => changeLocale(item)}
            aria-pressed={active}
            title={tLanguage(item)}
            className={cn(
              'inline-flex h-7 min-w-9 items-center justify-center rounded-sm px-2 text-[0.6875rem] font-semibold tracking-wide transition-colors',
              active
                ? 'bg-foreground text-background'
                : 'text-muted-foreground hover:bg-muted hover:text-foreground',
            )}
          >
            {item === 'pt-BR' ? 'PT' : 'EN'}
          </button>
        );
      })}
    </div>
  );
}
