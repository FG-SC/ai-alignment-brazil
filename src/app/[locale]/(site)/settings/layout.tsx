import type {Metadata} from 'next';
import {getTranslations} from 'next-intl/server';
import type {ReactNode} from 'react';
import {SettingsNav} from '@/components/settings-nav';

export async function generateMetadata({
  params,
}: {
  params: Promise<{locale: string}>;
}): Promise<Metadata> {
  const {locale} = await params;
  const t = await getTranslations({locale, namespace: 'Settings'});
  return {title: t('title'), robots: {index: false, follow: false}};
}

export default async function SettingsLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{locale: string}>;
}) {
  const {locale} = await params;
  const t = await getTranslations({locale, namespace: 'Settings'});

  return (
    <div className="page-shell py-10 sm:py-14">
      <div className="mx-auto max-w-4xl">
        <div className="max-w-2xl">
          <h1 className="font-serif text-4xl font-semibold leading-tight tracking-[-0.025em] text-foreground">
            {t('title')}
          </h1>
          <p className="mt-3 text-pretty text-sm leading-6 text-muted-foreground">
            {t('description')}
          </p>
        </div>

        <div className="mt-8 grid gap-8 md:grid-cols-[11rem_minmax(0,1fr)]">
          <aside>
            <SettingsNav />
          </aside>
          <div className="min-w-0">{children}</div>
        </div>
      </div>
    </div>
  );
}
