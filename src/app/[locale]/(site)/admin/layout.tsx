import type {Metadata} from 'next';
import {hasLocale} from 'next-intl';
import {getTranslations} from 'next-intl/server';
import type {ReactNode} from 'react';
import {routing} from '@/i18n/routing';
import {requireStaff} from '@/lib/auth';
import {AdminNav} from '@/components/admin-nav';

export async function generateMetadata({
  params,
}: {
  params: Promise<{locale: string}>;
}): Promise<Metadata> {
  const {locale} = await params;
  const t = await getTranslations({locale, namespace: 'Admin.overview'});
  return {
    title: t('eyebrow'),
    robots: {index: false, follow: false},
  };
}

export default async function AdminLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{locale: string}>;
}) {
  const {locale} = await params;
  if (!hasLocale(routing.locales, locale)) return null;
  const context = await requireStaff(locale, '/admin');

  return (
    <>
      <div className="border-b border-border bg-[#f7f5f0]">
        <div className="page-shell flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
          <AdminNav isAdmin={context.role === 'admin'} />
        </div>
      </div>
      {children}
    </>
  );
}
