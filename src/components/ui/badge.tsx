import {cva, type VariantProps} from 'class-variance-authority';
import type {HTMLAttributes} from 'react';
import {cn} from '@/lib/cn';

export const badgeVariants = cva(
  'inline-flex items-center gap-1 whitespace-nowrap rounded-sm border px-2 py-0.5 text-[0.6875rem] font-medium leading-5 tracking-wide',
  {
    variants: {
      variant: {
        default: 'border-transparent bg-accent text-accent-foreground',
        outline: 'border-border bg-transparent text-muted-foreground',
        neutral: 'border-border bg-muted text-secondary-foreground',
        warning: 'border-[#e9d6ad] bg-[#fbf3df] text-[#805300]',
        success: 'border-[#c1dccb] bg-[#edf6ef] text-[#16633e]',
        danger: 'border-[#ebc6c1] bg-[#fdf2f0] text-[#9a1c14]',
        demo: 'border-dashed border-[#cfc7b7] bg-transparent text-[#6d6557]',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  },
);

type BadgeProps = HTMLAttributes<HTMLSpanElement> &
  VariantProps<typeof badgeVariants>;

export function Badge({className, variant, ...props}: BadgeProps) {
  return (
    <span className={cn(badgeVariants({variant}), className)} {...props} />
  );
}
