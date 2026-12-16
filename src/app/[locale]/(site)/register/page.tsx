import type {Metadata} from 'next';
import {hasLocale} from 'next-intl';
import {getTranslations} from 'next-intl/server';
import {redirect} from 'next/navigation';
import {getPathname} from '@/i18n/navigation';
import {routing} from '@/i18n/routing';
import {getSessionContext} from '@/lib/auth';
import {RegisterForm} from '@/components/auth/register-form';

export async function generateMetadata({
  params,
}: {
  params: Promise<{locale: string}>;
}): Promise<Metadata> {
  const {locale} = await params;
  const t = await getTranslations({locale, namespace: 'Auth.register'});
  return {title: t('title'), description: t('description')};
}

export default async function RegisterPage({
  params,
}: {
  params: Promise<{locale: string}>;
}) {
  const {locale} = await params;
  if (!hasLocale(routing.locales, locale)) return null;
  const session = await getSessionContext();
  if (session.user) redirect(getPathname({locale, href: '/'}));

  const t = await getTranslations({locale, namespace: 'Auth.register'});
  const githubEnabled = process.env.NEXT_PUBLIC_GITHUB_OAUTH_ENABLED === 'true';
  const oauthQuery = new URLSearchParams({
    provider: 'github',
    locale,
    next: getPathname({locale, href: '/'}),
  });
  const githubHref = githubEnabled
    ? `/auth/oauth?${oauthQuery.toString()}`
    : null;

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
          <RegisterForm locale={locale} githubHref={githubHref} />
        </div>
      </div>
    </div>
  );
}
