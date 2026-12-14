import {ChevronLeft, ChevronRight} from 'lucide-react';
import {useTranslations} from 'next-intl';
import type {ComponentProps} from 'react';
import {Link} from '@/i18n/navigation';
import {cn} from '@/lib/cn';

type AppHref = ComponentProps<typeof Link>['href'];

export function Pagination({
  page,
  totalPages,
  previousHref,
  nextHref,
  className,
}: {
  page: number;
  totalPages: number;
  previousHref?: AppHref;
  nextHref?: AppHref;
  className?: string;
}) {
  const t = useTranslations('Pagination');
  if (totalPages <= 1) return null;

  const baseClass =
    'inline-flex h-9 items-center gap-1.5 rounded-md border border-border bg-card px-3 text-sm font-medium transition-colors';

  return (
    <nav
      aria-label={t('label')}
      className={cn('mt-10 flex items-center justify-between gap-4', className)}
    >
      {previousHref ? (
        <Link
          href={previousHref}
          rel="prev"
          className={cn(baseClass, 'text-foreground hover:bg-muted')}
        >
          <ChevronLeft aria-hidden="true" className="h-4 w-4" />
          {t('previous')}
        </Link>
      ) : (
        <span
          aria-disabled="true"
          className={cn(baseClass, 'text-muted-foreground/50')}
        >
          <ChevronLeft aria-hidden="true" className="h-4 w-4" />
          {t('previous')}
        </span>
      )}

      <p className="text-sm text-muted-foreground">
        {t('pageOf', {page, total: totalPages})}
      </p>

      {nextHref ? (
        <Link
          href={nextHref}
          rel="next"
          className={cn(baseClass, 'text-foreground hover:bg-muted')}
        >
          {t('next')}
          <ChevronRight aria-hidden="true" className="h-4 w-4" />
        </Link>
      ) : (
        <span
          aria-disabled="true"
          className={cn(baseClass, 'text-muted-foreground/50')}
        >
          {t('next')}
          <ChevronRight aria-hidden="true" className="h-4 w-4" />
        </span>
      )}
    </nav>
  );
}
