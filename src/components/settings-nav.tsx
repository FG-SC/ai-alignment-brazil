'use client';

import {useTranslations} from 'next-intl';
import {Link, usePathname} from '@/i18n/navigation';
import {cn} from '@/lib/cn';

const links = [
  {href: '/settings/profile' as const, key: 'profile'},
  {href: '/settings/account' as const, key: 'account'},
];

export function SettingsNav() {
  const t = useTranslations('Settings.nav');
  const pathname = usePathname();

  return (
    <nav aria-label={t('profile')} className="flex gap-1 md:flex-col">
      {links.map((link) => {
        const active = pathname === link.href;
        return (
          <Link
            key={link.href}
            href={link.href}
            aria-current={active ? 'page' : undefined}
            className={cn(
              'rounded-md px-3 py-2 text-sm font-medium transition-colors',
              active
                ? 'bg-foreground text-background'
                : 'text-muted-foreground hover:bg-muted hover:text-foreground',
            )}
          >
            {t(link.key)}
          </Link>
        );
      })}
    </nav>
  );
}
