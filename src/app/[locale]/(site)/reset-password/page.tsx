import type {Metadata} from 'next';
import {hasLocale} from 'next-intl';
import {getTranslations} from 'next-intl/server';
import {Link} from '@/i18n/navigation';
import {routing} from '@/i18n/routing';
import {createClient} from '@/lib/supabase/server';
import {Alert} from '@/components/ui/alert';
import {buttonVariants} from '@/components/ui/button';
import {ResetForm} from '@/components/auth/reset-form';

export async function generateMetadata({
  params,
}: {
  params: Promise<{locale: string}>;
}): Promise<Metadata> {
  const {locale} = await params;
  const t = await getTranslations({locale, namespace: 'Auth.reset'});
  return {title: t('title'), description: t('description')};
}

export default async function ResetPasswordPage({
  params,
}: {
  params: Promise<{locale: string}>;
}) {
  const {locale} = await params;
  if (!hasLocale(routing.locales, locale)) return null;

  const [t, supabase] = await Promise.all([
    getTranslations({locale, namespace: 'Auth.reset'}),
    createClient(),
  ]);
  const {
    data: {user},
  } = await supabase.auth.getUser();

  return (
    <div className="page-shell py-14 sm:py-20">
      <div className="mx-auto w-full max-w-md">
        <h1 className="font-serif text-4xl font-semibold leading-tight tracking-[-0.025em] text-foreground">
          {t('title')}
        </h1>
        <p className="mt-3 text-pretty text-sm leading-6 text-muted-foreground">
          {t('description')}
        </p>
        <div className="mt-7 rounded-lg border border-border bg-card p-5 shadow-subtle sm:p-7">
          {user ? (
            <ResetForm locale={locale} />
          ) : (
            <div>
              <Alert variant="danger">{t('invalidLink')}</Alert>
              <Link
                href="/forgot-password"
                className={buttonVariants({variant: 'outline', size: 'sm', className: 'mt-5'})}
              >
                {t('requestNew')}
              </Link>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
