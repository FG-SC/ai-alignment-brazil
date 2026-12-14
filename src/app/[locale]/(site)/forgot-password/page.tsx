import type {Metadata} from 'next';
import {hasLocale} from 'next-intl';
import {getTranslations} from 'next-intl/server';
import {routing} from '@/i18n/routing';
import {ForgotForm} from '@/components/auth/forgot-form';

export async function generateMetadata({
  params,
}: {
  params: Promise<{locale: string}>;
}): Promise<Metadata> {
  const {locale} = await params;
  const t = await getTranslations({locale, namespace: 'Auth.forgot'});
  return {title: t('title'), description: t('description')};
}

export default async function ForgotPasswordPage({
  params,
}: {
  params: Promise<{locale: string}>;
}) {
  const {locale} = await params;
  if (!hasLocale(routing.locales, locale)) return null;
  const t = await getTranslations({locale, namespace: 'Auth.forgot'});

  return (
    <div className="page-shell py-14 sm:py-20">
      <div className="mx-auto w-full max-w-md">
        <h1 className="font-serif text-4xl font-semibold leading-tight tracking-[-0.025em] text-foreground">
          {t('title')}
        </h1>
        <p className="mt-3 text-pretty text-sm leading-6 text-muted-foreground">
          {t('description')}
        </p>
        <div className="mt-7 rounded-lg border border-border bg-card p-5 shadow-subtle sm:p-7">
          <ForgotForm locale={locale} />
        </div>
      </div>
    </div>
  );
}
