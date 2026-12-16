'use client';

import {
  FilePlus2,
  FileText,
  FlaskConical,
  LogOut,
  Menu,
  ScrollText,
  Search,
  Settings,
  ShieldCheck,
  UserRound,
  X,
} from 'lucide-react';
import {useTranslations} from 'next-intl';
import {usePathname} from 'next/navigation';
import {useEffect, useState} from 'react';
import {signOutAction} from '@/actions/auth';
import {Link} from '@/i18n/navigation';
import type {AppLocale} from '@/i18n/routing';
import {LocaleSwitcher} from '@/components/locale-switcher';
import {cn} from '@/lib/cn';

export function MobileNav({
  locale,
  isSignedIn,
  isStaff,
  username,
}: {
  locale: AppLocale;
  isSignedIn: boolean;
  isStaff: boolean;
  username: string | null;
}) {
  const [openPath, setOpenPath] = useState<string | null>(null);
  const pathname = usePathname();
  const open = openPath === pathname;
  const t = useTranslations('Nav');
  const tCommon = useTranslations('Common');

  function close() {
    setOpenPath(null);
  }

  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpenPath(null);
    }
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const navItems = [
    {href: '/articles' as const, label: t('articles'), Icon: FileText},
    {href: '/experiments' as const, label: t('experiments'), Icon: FlaskConical},
    {href: '/guidelines' as const, label: t('guidelines'), Icon: ScrollText},
  ];

  return (
    <>
      <button
        type="button"
        onClick={() => setOpenPath(open ? null : pathname)}
        aria-expanded={open}
        aria-controls="mobile-navigation"
        aria-label={open ? tCommon('closeMenu') : tCommon('openMenu')}
        className="inline-flex h-10 w-10 items-center justify-center rounded-md text-foreground transition-colors hover:bg-muted lg:hidden"
      >
        {open ? (
          <X aria-hidden="true" className="h-5 w-5" />
        ) : (
          <Menu aria-hidden="true" className="h-5 w-5" />
        )}
      </button>

      <div
        id="mobile-navigation"
        hidden={!open}
        className="fixed inset-x-0 bottom-0 top-16 z-30 overflow-y-auto border-t border-border bg-background lg:hidden"
      >
        <div className="page-shell flex min-h-full flex-col py-5">
          <Link
            href="/search"
            onClick={close}
            className="flex h-11 items-center gap-2.5 rounded-md border border-border bg-card px-3 text-sm text-muted-foreground"
          >
            <Search aria-hidden="true" className="h-4 w-4" />
            {tCommon('searchPlaceholder')}
          </Link>

          <nav aria-label={t('mobileAria')} className="mt-5 flex flex-col">
            {navItems.map(({href, label, Icon}) => (
              <Link
                key={href}
                href={href}
                onClick={close}
                className="flex items-center gap-3 border-b border-border py-3.5 text-base font-medium text-foreground"
              >
                <Icon
                  aria-hidden="true"
                  className="h-[18px] w-[18px] text-muted-foreground"
                />
                {label}
              </Link>
            ))}
          </nav>

          <div className="mt-6 flex flex-col gap-2">
            {isSignedIn ? (
              <>
                <Link
                  href="/experiments/new"
                  onClick={close}
                  className="flex items-center gap-2.5 rounded-md px-3 py-2.5 text-sm font-medium text-foreground hover:bg-muted"
                >
                  <FlaskConical aria-hidden="true" className="h-4 w-4 text-muted-foreground" />
                  {t('newExperiment')}
                </Link>
                <Link
                  href="/articles/new"
                  onClick={close}
                  className="flex items-center gap-2.5 rounded-md px-3 py-2.5 text-sm font-medium text-foreground hover:bg-muted"
                >
                  <FilePlus2 aria-hidden="true" className="h-4 w-4 text-muted-foreground" />
                  {t('newArticle')}
                </Link>
                {username ? (
                  <Link
                    href={{pathname: '/people/[username]', params: {username}}}
                    onClick={close}
                    className="flex items-center gap-2.5 rounded-md px-3 py-2.5 text-sm font-medium text-foreground hover:bg-muted"
                  >
                    <UserRound aria-hidden="true" className="h-4 w-4 text-muted-foreground" />
                    {t('profile')}
                  </Link>
                ) : null}
                <Link
                  href="/settings/profile"
                  onClick={close}
                  className="flex items-center gap-2.5 rounded-md px-3 py-2.5 text-sm font-medium text-foreground hover:bg-muted"
                >
                  <Settings aria-hidden="true" className="h-4 w-4 text-muted-foreground" />
                  {t('settings')}
                </Link>
                {isStaff ? (
                  <Link
                    href="/admin"
                    onClick={close}
                    className="flex items-center gap-2.5 rounded-md px-3 py-2.5 text-sm font-medium text-foreground hover:bg-muted"
                  >
                    <ShieldCheck aria-hidden="true" className="h-4 w-4 text-muted-foreground" />
                    {t('admin')}
                  </Link>
                ) : null}
                <form action={signOutAction.bind(null, locale)}>
                  <button
                    type="submit"
                    className="flex w-full items-center gap-2.5 rounded-md px-3 py-2.5 text-left text-sm font-medium text-destructive hover:bg-[#fdf2f0]"
                  >
                    <LogOut aria-hidden="true" className="h-4 w-4" />
                    {t('signOut')}
                  </button>
                </form>
              </>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <Link
                  href="/login"
                  onClick={close}
                  className="inline-flex h-10 items-center justify-center rounded-md border border-input bg-card px-4 text-sm font-medium text-foreground hover:bg-muted"
                >
                  {t('signIn')}
                </Link>
                <Link
                  href="/register"
                  onClick={close}
                  className="inline-flex h-10 items-center justify-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary-hover"
                >
                  {t('signUp')}
                </Link>
              </div>
            )}
          </div>

          <div className="mt-auto flex items-center justify-between border-t border-border pt-5">
            <span className={cn('text-xs font-medium text-muted-foreground')}>
              {t('languageSwitch')}
            </span>
            <LocaleSwitcher />
          </div>
        </div>
      </div>
    </>
  );
}
