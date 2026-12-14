import {Orbit, Search} from 'lucide-react';
import {getTranslations} from 'next-intl/server';
import {Link} from '@/i18n/navigation';
import type {AppLocale} from '@/i18n/routing';
import {getSessionContext, isStaffRole} from '@/lib/auth';
import {getSiteName} from '@/lib/supabase/config';
import {HeaderSearch} from '@/components/header-search';
import {LocaleSwitcher} from '@/components/locale-switcher';
import {MobileNav} from '@/components/mobile-nav';
import {UserMenu} from '@/components/user-menu';

export async function SiteHeader({locale}: {locale: AppLocale}) {
  const [t, tCommon, session] = await Promise.all([
    getTranslations({locale, namespace: 'Nav'}),
    getTranslations({locale, namespace: 'Common'}),
    getSessionContext(),
  ]);
  const siteName = getSiteName();
  const staff = isStaffRole(session.role);
  const signedIn = Boolean(session.user && session.profile);

  const navLinks = [
    {href: '/articles' as const, label: t('articles')},
    {href: '/experiments' as const, label: t('experiments')},
    {href: '/guidelines' as const, label: t('guidelines')},
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background">
      <div className="page-shell flex h-16 items-center gap-3">
        <Link
          href="/"
          aria-label={tCommon('homeLabel')}
          className="flex shrink-0 items-center gap-2.5"
        >
          <span
            aria-hidden="true"
            className="flex h-8 w-8 items-center justify-center rounded-md bg-foreground text-background"
          >
            <Orbit className="h-[18px] w-[18px]" />
          </span>
          <span className="font-serif text-[1.2rem] font-semibold leading-none tracking-tight text-foreground">
            {siteName}
          </span>
        </Link>

        <nav
          aria-label={t('primaryAria')}
          className="ml-3 hidden items-center gap-0.5 lg:flex"
        >
          {navLinks.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="rounded-md px-3 py-2 text-sm font-medium text-[#3d4557] transition-colors hover:bg-muted hover:text-foreground"
            >
              {link.label}
            </Link>
          ))}
        </nav>

        <div className="ml-auto hidden items-center gap-2.5 lg:flex">
          <div className="hidden xl:block">
            <HeaderSearch locale={locale} />
          </div>
          <Link
            href="/search"
            aria-label={tCommon('search')}
            className="hidden h-9 w-9 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground xl:hidden lg:inline-flex"
          >
            <Search aria-hidden="true" className="h-4 w-4" />
          </Link>
          <LocaleSwitcher />
          {signedIn && session.profile ? (
            <UserMenu
              locale={locale}
              displayName={session.profile.display_name}
              username={session.profile.username}
              avatarUrl={session.profile.avatar_url}
              role={session.role ?? 'member'}
            />
          ) : (
            <div className="flex items-center gap-1.5">
              <Link
                href="/login"
                className="inline-flex h-9 items-center rounded-md px-3 text-sm font-medium text-foreground transition-colors hover:bg-muted"
              >
                {t('signIn')}
              </Link>
              <Link
                href="/register"
                className="inline-flex h-9 items-center rounded-md bg-primary px-3.5 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary-hover"
              >
                {t('signUp')}
              </Link>
            </div>
          )}
        </div>

        <div className="ml-auto flex items-center gap-1 lg:hidden">
          <Link
            href="/search"
            aria-label={tCommon('search')}
            className="inline-flex h-10 w-10 items-center justify-center rounded-md text-foreground transition-colors hover:bg-muted"
          >
            <Search aria-hidden="true" className="h-[18px] w-[18px]" />
          </Link>
          <MobileNav
            locale={locale}
            isSignedIn={signedIn}
            isStaff={staff}
            username={session.profile?.username ?? null}
          />
        </div>
      </div>
    </header>
  );
}
