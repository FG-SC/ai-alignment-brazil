import type {Components} from 'react-markdown';
import ReactMarkdown from 'react-markdown';
import rehypeHighlight from 'rehype-highlight';
import rehypeKatex from 'rehype-katex';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import {cn} from '@/lib/cn';

const components: Components = {
  a({href, children, ...props}) {
    const external = Boolean(href && /^https?:\/\//i.test(href));
    return (
      <a
        href={href}
        {...props}
        {...(external
          ? {target: '_blank', rel: 'noopener noreferrer nofollow'}
          : {})}
      >
        {children}
      </a>
    );
  },
  img({src, alt}) {
    const source = typeof src === 'string' ? src : '';
    if (!/^(https?:\/\/|\/)/i.test(source)) return null;
    return (
      // Image URLs are authored by platform users. The browser loads them
      // directly; no HTML is injected into the document.
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={source}
        alt={alt || ''}
        loading="lazy"
        className="my-6 h-auto w-full rounded-md border border-border"
      />
    );
  },
  table({children}) {
    return (
      <div className="my-5 overflow-x-auto">
        <table>{children}</table>
      </div>
    );
  },
};

export function MarkdownContent({
  content,
  className,
  compact = false,
}: {
  content: string;
  className?: string;
  compact?: boolean;
}) {
  return (
    <div
      className={cn(
        'prose-content max-w-none',
        compact && 'prose-compact',
        className,
      )}
    >
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkMath]}
        rehypePlugins={[
          rehypeKatex,
          [rehypeHighlight, {detect: false, ignoreMissing: true}],
        ]}
        components={components}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}
