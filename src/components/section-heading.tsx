import type {ReactNode} from 'react';
import {cn} from '@/lib/cn';

export function SectionHeading({
  eyebrow,
  title,
  description,
  action,
  className,
  align = 'left',
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
  align?: 'left' | 'center';
}) {
  return (
    <div
      className={cn(
        'flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between',
        align === 'center' && 'items-center text-center sm:flex-col sm:items-center',
        className,
      )}
    >
      <div className={cn('max-w-2xl', align === 'center' && 'mx-auto')}>
        {eyebrow ? <p className="eyebrow">{eyebrow}</p> : null}
        <h2
          className={cn(
            'mt-2 font-serif text-3xl font-semibold leading-[1.12] tracking-[-0.02em] text-foreground sm:text-[2.15rem]',
            align === 'center' && 'display-balance',
          )}
        >
          {title}
        </h2>
        {description ? (
          <p className="mt-3 text-pretty text-sm leading-6 text-muted-foreground sm:text-[0.9375rem] sm:leading-7">
            {description}
          </p>
        ) : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}
