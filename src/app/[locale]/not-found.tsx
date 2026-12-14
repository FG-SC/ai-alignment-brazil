import {FileQuestion} from 'lucide-react';
import {getTranslations} from 'next-intl/server';
import {Link} from '@/i18n/navigation';

export default async function NotFound() {
  const t = await getTranslations('Common');

  return (
    <main className="flex flex-1 items-center justify-center px-5 py-24">
      <div className="max-w-md text-center">
        <FileQuestion
          aria-hidden="true"
          className="mx-auto mb-6 h-9 w-9 text-muted-foreground"
        />
        <p className="eyebrow mb-3">404</p>
        <h1 className="font-serif text-4xl font-semibold tracking-tight text-foreground sm:text-5xl">
          {t('notFoundTitle')}
        </h1>
        <p className="mt-4 text-pretty text-base leading-7 text-muted-foreground">
          {t('notFoundDescription')}
        </p>
        <Link
          href="/"
          className="mt-8 inline-flex h-10 items-center justify-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary-hover"
        >
          {t('notFoundCta')}
        </Link>
      </div>
    </main>
  );
}
