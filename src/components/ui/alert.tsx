import {cva, type VariantProps} from 'class-variance-authority';
import type {HTMLAttributes} from 'react';
import {cn} from '@/lib/cn';

const alertVariants = cva(
  'flex gap-3 rounded-md border px-4 py-3 text-sm leading-6',
  {
    variants: {
      variant: {
        info: 'border-[#cfd6ea] bg-[#f4f6fc] text-[#283350]',
        success: 'border-[#c1dccb] bg-[#f0f7f2] text-[#174f33]',
        warning: 'border-[#e9d6ad] bg-[#fbf4e3] text-[#694600]',
        danger: 'border-[#ebc6c1] bg-[#fdf3f1] text-[#871b13]',
      },
    },
    defaultVariants: {
      variant: 'info',
    },
  },
);

type AlertProps = HTMLAttributes<HTMLDivElement> &
  VariantProps<typeof alertVariants>;

export function Alert({className, variant, ...props}: AlertProps) {
  return (
    <div
      role="status"
      className={cn(alertVariants({variant}), className)}
      {...props}
    />
  );
}
