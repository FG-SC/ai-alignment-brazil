'use client';

import {
  Bold,
  Code2,
  Heading2,
  Image as ImageIcon,
  Italic,
  Link2,
  List,
  Quote,
  Sigma,
} from 'lucide-react';
import {useTranslations} from 'next-intl';
import {useId, useRef, useState} from 'react';
import {MarkdownContent} from '@/components/markdown-content';
import {cn} from '@/lib/cn';

type ToolbarAction =
  | 'bold'
  | 'italic'
  | 'heading'
  | 'link'
  | 'code'
  | 'math'
  | 'list'
  | 'quote'
  | 'image';

export function MarkdownEditor({
  id,
  name,
  defaultValue = '',
  rows = 10,
  placeholder,
  className,
}: {
  id?: string;
  name: string;
  defaultValue?: string;
  rows?: number;
  placeholder?: string;
  className?: string;
}) {
  const t = useTranslations('MarkdownEditor');
  const generatedId = useId();
  const fieldId = id ?? generatedId;
  const [value, setValue] = useState(defaultValue);
  const [mode, setMode] = useState<'write' | 'preview'>('write');
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  function focusSelection(start: number, end: number) {
    requestAnimationFrame(() => {
      const textarea = textareaRef.current;
      if (!textarea) return;
      textarea.focus();
      textarea.setSelectionRange(start, end);
    });
  }

  function replaceSelection(before: string, after: string, placeholderText: string) {
    const textarea = textareaRef.current;
    if (!textarea) return;
    const start = textarea.selectionStart ?? value.length;
    const end = textarea.selectionEnd ?? value.length;
    const selected = value.slice(start, end) || placeholderText;
    const next = `${value.slice(0, start)}${before}${selected}${after}${value.slice(end)}`;
    setValue(next);
    const cursorStart = start + before.length;
    focusSelection(cursorStart, cursorStart + selected.length);
  }

  function prefixSelection(prefix: string) {
    const textarea = textareaRef.current;
    if (!textarea) return;
    const start = textarea.selectionStart ?? value.length;
    const end = textarea.selectionEnd ?? value.length;
    const lineStart = value.lastIndexOf('\n', Math.max(0, start - 1)) + 1;
    let lineEnd = value.indexOf('\n', end);
    if (lineEnd === -1) lineEnd = value.length;
    const selected = value.slice(lineStart, lineEnd);
    const prefixed = selected
      .split('\n')
      .map((line) => `${prefix}${line}`)
      .join('\n');
    const next = `${value.slice(0, lineStart)}${prefixed}${value.slice(lineEnd)}`;
    setValue(next);
    focusSelection(
      lineStart + prefix.length,
      lineStart + prefixed.length,
    );
  }

  function applyAction(action: ToolbarAction) {
    switch (action) {
      case 'bold':
        replaceSelection('**', '**', t('bold'));
        break;
      case 'italic':
        replaceSelection('*', '*', t('italic'));
        break;
      case 'heading':
        prefixSelection('## ');
        break;
      case 'link':
        replaceSelection('[', `](${t('linkUrl')})`, t('linkText'));
        break;
      case 'code':
        replaceSelection('```\n', '\n```', '');
        break;
      case 'math':
        replaceSelection('$', '$', 'x');
        break;
      case 'list':
        prefixSelection('- ');
        break;
      case 'quote':
        prefixSelection('> ');
        break;
      case 'image':
        replaceSelection('![', `](${t('imageUrl')})`, t('imageAlt'));
        break;
    }
  }

  const toolbar: Array<{action: ToolbarAction; label: string; Icon: typeof Bold}> = [
    {action: 'bold', label: t('bold'), Icon: Bold},
    {action: 'italic', label: t('italic'), Icon: Italic},
    {action: 'heading', label: t('heading'), Icon: Heading2},
    {action: 'link', label: t('link'), Icon: Link2},
    {action: 'code', label: t('code'), Icon: Code2},
    {action: 'math', label: t('math'), Icon: Sigma},
    {action: 'list', label: t('list'), Icon: List},
    {action: 'quote', label: t('quote'), Icon: Quote},
    {action: 'image', label: t('image'), Icon: ImageIcon},
  ];

  return (
    <div className={cn('overflow-hidden rounded-md border border-input bg-card', className)}>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-[#faf8f3] px-2 py-1.5">
        <div
          className="flex flex-wrap items-center gap-0.5"
          role="toolbar"
          aria-label={t('toolbarLabel')}
        >
          {toolbar.map(({action, label, Icon}) => (
            <button
              key={action}
              type="button"
              title={label}
              aria-label={label}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => {
                setMode('write');
                applyAction(action);
              }}
              className="inline-flex h-8 w-8 items-center justify-center rounded-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              <Icon aria-hidden="true" className="h-[15px] w-[15px]" />
            </button>
          ))}
        </div>
        <div className="inline-flex rounded-sm border border-border bg-card p-0.5">
          <button
            type="button"
            aria-pressed={mode === 'write'}
            onClick={() => setMode('write')}
            className={cn(
              'rounded-sm px-2.5 py-1 text-xs font-medium transition-colors',
              mode === 'write'
                ? 'bg-foreground text-background'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            {t('write')}
          </button>
          <button
            type="button"
            aria-pressed={mode === 'preview'}
            onClick={() => setMode('preview')}
            className={cn(
              'rounded-sm px-2.5 py-1 text-xs font-medium transition-colors',
              mode === 'preview'
                ? 'bg-foreground text-background'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            {t('preview')}
          </button>
        </div>
      </div>

      <textarea
        ref={textareaRef}
        id={fieldId}
        name={name}
        rows={rows}
        value={value}
        onChange={(event) => setValue(event.target.value)}
        placeholder={placeholder}
        spellCheck
        hidden={mode === 'preview'}
        className="block w-full resize-y bg-card px-3.5 py-3 font-sans text-sm leading-6 text-foreground placeholder:text-muted-foreground/70 focus-visible:outline-none"
      />

      {mode === 'preview' ? (
        <div className="min-h-32 border-t border-border px-4 py-4">
          {value.trim() ? (
            <MarkdownContent content={value} compact />
          ) : (
            <p className="text-sm text-muted-foreground">{t('previewEmpty')}</p>
          )}
        </div>
      ) : null}
    </div>
  );
}
