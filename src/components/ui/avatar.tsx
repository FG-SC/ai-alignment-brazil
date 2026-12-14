import {getInitials} from '@/lib/format';
import {cn} from '@/lib/cn';

const sizes = {
  xs: 'h-6 w-6 text-[0.6rem]',
  sm: 'h-8 w-8 text-[0.7rem]',
  md: 'h-10 w-10 text-xs',
  lg: 'h-16 w-16 text-lg',
  xl: 'h-24 w-24 text-2xl',
} as const;

const palettes = [
  'bg-[#e4e7fb] text-[#2d388f]',
  'bg-[#e8efe6] text-[#315d3f]',
  'bg-[#f5e9dc] text-[#7d4d25]',
  'bg-[#e9e4f1] text-[#5a3e82]',
  'bg-[#e2eef1] text-[#286071]',
];

function paletteFor(name: string) {
  let total = 0;
  for (const char of name) total += char.charCodeAt(0);
  return palettes[total % palettes.length];
}

export function Avatar({
  name,
  src,
  size = 'md',
  alt,
  className,
}: {
  name: string | null | undefined;
  src?: string | null;
  size?: keyof typeof sizes;
  alt?: string;
  className?: string;
}) {
  const label = name || '?';

  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full border border-border/80 font-semibold',
        src ? 'bg-muted' : paletteFor(label),
        sizes[size],
        className,
      )}
    >
      {src ? (
        // User-provided avatar URLs are displayed directly rather than sent
        // through the image optimizer.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={src}
          alt={alt || ''}
          loading="lazy"
          className="h-full w-full object-cover"
          referrerPolicy="no-referrer"
        />
      ) : (
        <span aria-hidden={alt ? undefined : true}>{getInitials(label)}</span>
      )}
    </span>
  );
}
