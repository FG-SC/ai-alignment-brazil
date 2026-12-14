import type {Metadata} from 'next';
import {hasLocale} from 'next-intl';
import {getTranslations} from 'next-intl/server';
import {redirect} from 'next/navigation';
import {getPathname} from '@/i18n/navigation';
import {routing} from '@/i18n/routing';
import {getSessionContext} from '@/lib/auth';
import {isSafeNextPath} from '@/lib/paths';
import {Alert} from '@/components/ui/alert';
import {LoginForm} from '@/components/auth/login-form';
import {DemoAccounts} from '@/components/auth/demo-accounts';

function first(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{locale: string}>;
}): Promise<Metadata> {
  const {locale} = await params;
  const t = await getTranslations({locale, namespace: 'Auth.login'});
  return {title: t('title'), description: t('description')};
}

export default async function LoginPage({
  params,
  searchParams,
}: {
  params: Promise<{locale: string}>;
  searchParams: Promise<{
    next?: string | string[];
    reset?: string | string[];
    deleted?: string | string[];
    error?: string | string[];
  }>;
}) {
  const {locale} = await params;
  if (!hasLocale(routing.locales, locale)) return null;
  const query = await searchParams;

  const rawNext = first(query.next);
  const safeNext = isSafeNextPath(rawNext) ? rawNext : undefined;

  const session = await getSessionContext();
  if (session.user) {
    redirect(safeNext ?? getPathname({locale, href: '/'}));
  }

  const [t, tAuth, tErrors] = await Promise.all([
    getTranslations({locale, namespace: 'Auth.login'}),
    getTranslations({locale, namespace: 'Auth'}),
    getTranslations({locale, namespace: 'Errors'}),
  ]);

  const errorCode = first(query.error);
  const resetSuccess = first(query.reset) === '1';
  const deletedSuccess = first(query.deleted) === '1';

  let errorMessage: string | null = null;
  if (errorCode === 'oauth_unavailable') {
    errorMessage = tAuth('githubUnavailable');
  } else if (errorCode) {
    errorMessage = tErrors('generic');
  }

  const homePath = getPathname({locale, href: '/'});
  const callbackNext = safeNext ?? homePath;
  const githubEnabled = process.env.NEXT_PUBLIC_GITHUB_OAUTH_ENABLED === 'true';
  const oauthQuery = new URLSearchParams({
    provider: 'github',
    locale,
    next: callbackNext,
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

        <div className="mt-6 space-y-3">
          {resetSuccess ? <Alert variant="success">{t('resetSuccess')}</Alert> : null}
          {deletedSuccess ? (
            <Alert variant="success">{t('deletedSuccess')}</Alert>
          ) : null}
          {errorMessage ? <Alert variant="danger">{errorMessage}</Alert> : null}
        </div>

        <div className="mt-7 rounded-lg border border-border bg-card p-5 shadow-subtle sm:p-7">
          <LoginForm locale={locale} next={safeNext} githubHref={githubHref} />
        </div>
        <DemoAccounts locale={locale} next={safeNext} />
      </div>
    </div>
  );
}
