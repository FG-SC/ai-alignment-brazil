import {Mail, Orbit} from 'lucide-react';
import {getTranslations} from 'next-intl/server';
import {Link} from '@/i18n/navigation';
import type {AppLocale} from '@/i18n/routing';
import {getSessionContext} from '@/lib/auth';
import {getSiteName, isDemoMode} from '@/lib/supabase/config';
import {contactEmail} from '@/lib/site';

export async function SiteFooter({locale}: {locale: AppLocale}) {
  const [t, session] = await Promise.all([
    getTranslations({locale, namespace: 'Footer'}),
    getSessionContext(),
  ]);
  const siteName = getSiteName();
  const demoMode = isDemoMode();
  const signedIn = Boolean(session.user && session.profile);
  const year = new Date().getFullYear();
  const email = contactEmail();

  return (
    <footer className="mt-20 border-t border-border bg-[#f7f5f0]">
      <div className="page-shell py-14">
        <div className="grid gap-10 md:grid-cols-[1.5fr_1fr_1fr_1fr]">
          <div className="max-w-sm">
            <Link
              href="/"
              className="inline-flex items-center gap-2.5"
              aria-label={siteName}
            >
              <span
                aria-hidden="true"
                className="flex h-7 w-7 items-center justify-center rounded-md bg-foreground text-background"
              >
                <Orbit className="h-4 w-4" />
              </span>
              <span className="font-serif text-lg font-semibold tracking-tight text-foreground">
                {siteName}
              </span>
            </Link>
            <p className="mt-4 text-sm leading-6 text-muted-foreground">
              {t('description')}
            </p>
            {email ? (
              <a
                href={`mailto:${email}`}
                className="mt-5 inline-flex items-center gap-2 text-sm font-medium text-foreground underline decoration-border underline-offset-4 hover:decoration-foreground"
              >
                <Mail aria-hidden="true" className="h-4 w-4 text-muted-foreground" />
                {t('contact')}
              </a>
            ) : null}
          </div>

          <nav aria-label={t('explore')}>
            <h2 className="eyebrow">{t('explore')}</h2>
            <ul className="mt-4 space-y-2.5 text-sm">
              <li>
                <Link
                  href="/articles"
                  className="text-muted-foreground transition-colors hover:text-foreground"
                >
                  {t('articles')}
                </Link>
              </li>
              <li>
                <Link
                  href="/experiments"
                  className="text-muted-foreground transition-colors hover:text-foreground"
                >
                  {t('experiments')}
                </Link>
              </li>
              <li>
                <Link
                  href="/guidelines"
                  className="text-muted-foreground transition-colors hover:text-foreground"
                >
                  {t('guidelines')}
                </Link>
              </li>
            </ul>
          </nav>

          <nav aria-label={t('community')}>
            <h2 className="eyebrow">{t('community')}</h2>
            <ul className="mt-4 space-y-2.5 text-sm">
              <li>
                <Link
                  href="/search"
                  className="text-muted-foreground transition-colors hover:text-foreground"
                >
                  {t('search')}
                </Link>
              </li>
              {signedIn && session.profile ? (
                <li>
                  <Link
                    href={{
                      pathname: '/people/[username]',
                      params: {username: session.profile.username},
                    }}
                    className="text-muted-foreground transition-colors hover:text-foreground"
                  >
                    {session.profile.display_name}
                  </Link>
                </li>
              ) : (
                <>
                  <li>
                    <Link
                      href="/login"
                      className="text-muted-foreground transition-colors hover:text-foreground"
                    >
                      {t('signIn')}
                    </Link>
                  </li>
                  <li>
                    <Link
                      href="/register"
                      className="text-muted-foreground transition-colors hover:text-foreground"
                    >
                      {t('signUp')}
                    </Link>
                  </li>
                </>
              )}
            </ul>
          </nav>

          <nav aria-label={t('legal')}>
            <h2 className="eyebrow">{t('legal')}</h2>
            <ul className="mt-4 space-y-2.5 text-sm">
              <li>
                <Link
                  href="/guidelines"
                  className="text-muted-foreground transition-colors hover:text-foreground"
                >
                  {t('guidelines')}
                </Link>
              </li>
              <li>
                <Link
                  href="/privacy"
                  className="text-muted-foreground transition-colors hover:text-foreground"
                >
                  {t('privacy')}
                </Link>
              </li>
              <li>
                <Link
                  href="/terms"
                  className="text-muted-foreground transition-colors hover:text-foreground"
                >
                  {t('terms')}
                </Link>
              </li>
            </ul>
          </nav>
        </div>

        <div className="mt-12 flex flex-col gap-3 border-t border-border pt-5 text-xs leading-5 text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          {demoMode ? (
            <p className="max-w-2xl text-pretty">{t('demoNotice')}</p>
          ) : null}
          <p className="shrink-0">
            {t('rights', {year, siteName})}
          </p>
        </div>
      </div>
    </footer>
  );
}
