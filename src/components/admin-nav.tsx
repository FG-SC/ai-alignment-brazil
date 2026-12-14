'use client';

import {ArrowLeft} from 'lucide-react';
import {useTranslations} from 'next-intl';
import {Link, usePathname} from '@/i18n/navigation';
import {cn} from '@/lib/cn';

export function AdminNav({isAdmin}: {isAdmin: boolean}) {
  const t = useTranslations('Admin.nav');
  const pathname = usePathname();

  const items = [
    {href: '/admin' as const, label: t('overview')},
    {href: '/admin/reports' as const, label: t('reports')},
    {href: '/admin/content' as const, label: t('content')},
    ...(isAdmin ? [{href: '/admin/people' as const, label: t('people')}] : []),
  ];

  return (
    <nav className="flex flex-wrap items-center gap-1">
      {items.map((item) => {
        const active =
          item.href === '/admin'
            ? pathname === '/admin'
            : pathname === item.href ||
              pathname.startsWith(`${item.href}/`);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? 'page' : undefined}
            className={cn(
              'rounded-md px-3 py-1.5 text-sm font-medium transition-colors',
              active
                ? 'bg-foreground text-background'
                : 'text-muted-foreground hover:bg-muted hover:text-foreground',
            )}
          >
            {item.label}
          </Link>
        );
      })}
      <Link
        href="/"
        className="ml-1 inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
      >
        <ArrowLeft aria-hidden="true" className="h-3.5 w-3.5" />
        {t('backToSite')}
      </Link>
    </nav>
  );
}
