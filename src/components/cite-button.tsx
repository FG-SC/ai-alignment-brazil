'use client';

import {Check, Copy, Quote} from 'lucide-react';
import {useTranslations} from 'next-intl';
import {useState} from 'react';
import {Button} from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';

export function CiteButton({
  bibtex,
  className,
}: {
  bibtex: string;
  className?: string;
}) {
  const t = useTranslations('Cite');
  const tCommon = useTranslations('Common');
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(bibtex);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      setCopied(false);
    }
  }

  return (
    <Dialog
      onOpenChange={(open) => {
        if (!open) setCopied(false);
      }}
    >
      <DialogTrigger asChild>
        <Button type="button" variant="outline" size="sm" className={className}>
          <Quote aria-hidden="true" />
          {t('button')}
        </Button>
      </DialogTrigger>
      <DialogContent closeLabel={tCommon('close')} className="max-w-xl">
        <DialogHeader>
          <DialogTitle>{t('title')}</DialogTitle>
          <DialogDescription>{t('description')}</DialogDescription>
        </DialogHeader>
        <pre className="max-h-80 overflow-auto rounded-md border border-[#2b3344] bg-code p-4 font-mono text-xs leading-6 text-[#e9edf5]">
          <code>{bibtex}</code>
        </pre>
        <div className="mt-5 flex justify-end">
          <Button type="button" onClick={copy} size="sm">
            {copied ? (
              <Check aria-hidden="true" />
            ) : (
              <Copy aria-hidden="true" />
            )}
            {copied ? t('copied') : t('copy')}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
