import {MailCheck} from 'lucide-react';
import type {Metadata} from 'next';
import {hasLocale} from 'next-intl';
import {getTranslations} from 'next-intl/server';
import {Link} from '@/i18n/navigation';
import {routing} from '@/i18n/routing';
import {ResendForm} from '@/components/auth/resend-form';

function first(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{locale: string}>;
}): Promise<Metadata> {
  const {locale} = await params;
  const t = await getTranslations({locale, namespace: 'Auth.verify'});
  return {title: t('title')};
}

export default async function VerifyEmailPage({
  params,
  searchParams,
}: {
  params: Promise<{locale: string}>;
  searchParams: Promise<{email?: string | string[]}>;
}) {
  const {locale} = await params;
  if (!hasLocale(routing.locales, locale)) return null;
  const query = await searchParams;
  const email = first(query.email)?.trim() || undefined;
  const t = await getTranslations({locale, namespace: 'Auth.verify'});

  return (
    <div className="page-shell py-14 sm:py-20">
      <div className="mx-auto w-full max-w-md">
        <span className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-border bg-card text-primary">
          <MailCheck aria-hidden="true" className="h-5 w-5" />
        </span>
        <h1 className="mt-5 font-serif text-4xl font-semibold leading-tight tracking-[-0.025em] text-foreground">
          {t('title')}
        </h1>
        <p className="mt-3 text-pretty text-sm leading-6 text-muted-foreground">
          {email ? t('sentTo', {email}) : t('noEmailDescription')}
        </p>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">{t('checkSpam')}</p>

        <div className="mt-7 rounded-lg border border-border bg-card p-5 shadow-subtle sm:p-7">
          <ResendForm locale={locale} defaultEmail={email} />
          <p className="mt-5 text-center text-sm">
            <Link
              href="/login"
              className="font-medium text-primary underline-offset-4 hover:underline"
            >
              {t('backToLogin')}
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
