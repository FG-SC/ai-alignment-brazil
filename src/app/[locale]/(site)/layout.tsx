import {hasLocale} from 'next-intl';
import {getTranslations} from 'next-intl/server';
import {notFound} from 'next/navigation';
import type {ReactNode} from 'react';
import {routing, type AppLocale} from '@/i18n/routing';
import {SiteFooter} from '@/components/site-footer';
import {SiteHeader} from '@/components/site-header';

export default async function SiteLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{locale: string}>;
}) {
  const {locale} = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  const t = await getTranslations({locale, namespace: 'Common'});

  return (
    <div className="flex min-h-screen flex-col">
      <a
        href="#main"
        className="sr-only z-50 rounded-md bg-foreground px-4 py-2 text-sm font-medium text-background focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
      >
        {t('skipToContent')}
      </a>
      <SiteHeader locale={locale as AppLocale} />
      <main id="main" className="flex-1">
        {children}
      </main>
      <SiteFooter locale={locale as AppLocale} />
    </div>
  );
}
