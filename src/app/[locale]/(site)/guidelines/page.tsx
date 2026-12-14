import type {Metadata} from 'next';
import {hasLocale} from 'next-intl';
import {getTranslations} from 'next-intl/server';
import {routing} from '@/i18n/routing';
import {excerptFromMarkdown} from '@/lib/format';
import {contactEmail} from '@/lib/site';
import {MarkdownContent} from '@/components/markdown-content';

export async function generateMetadata({
  params,
}: {
  params: Promise<{locale: string}>;
}): Promise<Metadata> {
  const {locale} = await params;
  const t = await getTranslations({locale, namespace: 'Guidelines'});
  const content = t('content').replaceAll('CONTACT_EMAIL_PLACEHOLDER', contactEmail());
  return {
    title: locale === 'en' ? 'Community guidelines' : 'Diretrizes da comunidade',
    description: excerptFromMarkdown(content, 160),
  };
}

export default async function GuidelinesPage({
  params,
}: {
  params: Promise<{locale: string}>;
}) {
  const {locale} = await params;
  if (!hasLocale(routing.locales, locale)) return null;
  const t = await getTranslations({locale, namespace: 'Guidelines'});
  const content = t('content').replaceAll('CONTACT_EMAIL_PLACEHOLDER', contactEmail());

  return (
    <article className="article-shell py-10 sm:py-14">
      <MarkdownContent content={content} />
    </article>
  );
}
