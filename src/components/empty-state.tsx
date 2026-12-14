import {FileText} from 'lucide-react';
import type {ReactNode} from 'react';
import {cn} from '@/lib/cn';

export function EmptyState({
  title,
  description,
  action,
  className,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center rounded-lg border border-dashed border-[#d3ccbe] bg-[#faf8f3] px-6 py-14 text-center',
        className,
      )}
    >
      <span className="mb-4 inline-flex h-10 w-10 items-center justify-center rounded-full border border-border bg-card text-muted-foreground">
        <FileText aria-hidden="true" className="h-4 w-4" />
      </span>
      <h3 className="font-serif text-xl font-semibold tracking-tight text-foreground">
        {title}
      </h3>
      {description ? (
        <p className="mt-2 max-w-md text-pretty text-sm leading-6 text-muted-foreground">
          {description}
        </p>
      ) : null}
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}
