import {
  ChevronDown,
  FilePlus2,
  FlaskConical,
  LogOut,
  Settings,
  ShieldCheck,
  UserRound,
} from 'lucide-react';
import {getTranslations} from 'next-intl/server';
import {signOutAction} from '@/actions/auth';
import {Link} from '@/i18n/navigation';
import type {AppLocale} from '@/i18n/routing';
import type {AppRole} from '@/lib/types';
import {Avatar} from '@/components/ui/avatar';

export async function UserMenu({
  locale,
  displayName,
  username,
  avatarUrl,
  role,
}: {
  locale: AppLocale;
  displayName: string;
  username: string;
  avatarUrl: string | null;
  role: AppRole;
}) {
  const t = await getTranslations({locale, namespace: 'Nav'});
  const staff = role === 'moderator' || role === 'admin';

  return (
    <details className="group relative">
      <summary
        aria-label={`${t('accountMenu')}: ${displayName}`}
        className="flex cursor-pointer list-none items-center gap-2 rounded-full border border-transparent p-1 pr-2 text-sm font-medium text-foreground transition-colors hover:bg-muted [&::-webkit-details-marker]:hidden"
      >
        <Avatar name={displayName} src={avatarUrl} size="sm" />
        <span className="max-w-28 truncate">{displayName}</span>
        <ChevronDown
          aria-hidden="true"
          className="h-3.5 w-3.5 text-muted-foreground transition-transform group-open:rotate-180"
        />
      </summary>
      <div className="absolute right-0 z-50 mt-2 w-64 rounded-lg border border-border bg-card p-1.5 shadow-subtle">
        <div className="px-3 py-2.5">
          <p className="truncate text-sm font-semibold text-foreground">
            {displayName}
          </p>
          <p className="mt-0.5 truncate text-xs text-muted-foreground">
            @{username}
          </p>
        </div>
        <div className="hairline my-1" />
        <Link
          href="/experiments/new"
          className="flex items-center gap-2.5 rounded-sm px-3 py-2 text-sm text-secondary-foreground transition-colors hover:bg-muted"
        >
          <FlaskConical aria-hidden="true" className="h-4 w-4 text-muted-foreground" />
          {t('newExperiment')}
        </Link>
        <Link
          href="/articles/new"
          className="flex items-center gap-2.5 rounded-sm px-3 py-2 text-sm text-secondary-foreground transition-colors hover:bg-muted"
        >
          <FilePlus2 aria-hidden="true" className="h-4 w-4 text-muted-foreground" />
          {t('newArticle')}
        </Link>
        <div className="hairline my-1" />
        <Link
          href={{pathname: '/people/[username]', params: {username}}}
          className="flex items-center gap-2.5 rounded-sm px-3 py-2 text-sm text-secondary-foreground transition-colors hover:bg-muted"
        >
          <UserRound aria-hidden="true" className="h-4 w-4 text-muted-foreground" />
          {t('profile')}
        </Link>
        <Link
          href="/settings/profile"
          className="flex items-center gap-2.5 rounded-sm px-3 py-2 text-sm text-secondary-foreground transition-colors hover:bg-muted"
        >
          <Settings aria-hidden="true" className="h-4 w-4 text-muted-foreground" />
          {t('settings')}
        </Link>
        {staff ? (
          <Link
            href="/admin"
            className="flex items-center gap-2.5 rounded-sm px-3 py-2 text-sm text-secondary-foreground transition-colors hover:bg-muted"
          >
            <ShieldCheck
              aria-hidden="true"
              className="h-4 w-4 text-muted-foreground"
            />
            {t('admin')}
          </Link>
        ) : null}
        <div className="hairline my-1" />
        <form action={signOutAction.bind(null, locale)}>
          <button
            type="submit"
            className="flex w-full items-center gap-2.5 rounded-sm px-3 py-2 text-left text-sm text-destructive transition-colors hover:bg-[#fdf2f0]"
          >
            <LogOut aria-hidden="true" className="h-4 w-4" />
            {t('signOut')}
          </button>
        </form>
      </div>
    </details>
  );
}
