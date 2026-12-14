import {Download} from 'lucide-react';
import {hasLocale} from 'next-intl';
import {getTranslations} from 'next-intl/server';
import {routing} from '@/i18n/routing';
import {requireProfile} from '@/lib/auth';
import {formatDate} from '@/lib/format';
import {buttonVariants} from '@/components/ui/button';
import {DeleteAccountForm} from '@/components/delete-account-form';

export default async function SettingsAccountPage({
  params,
}: {
  params: Promise<{locale: string}>;
}) {
  const {locale} = await params;
  if (!hasLocale(routing.locales, locale)) return null;
  const context = await requireProfile(locale, '/settings/account');
  const [t, tRoles] = await Promise.all([
    getTranslations({locale, namespace: 'Settings.account'}),
    getTranslations({locale, namespace: 'Roles'}),
  ]);

  return (
    <div className="space-y-6">
      <section className="rounded-lg border border-border bg-card p-5 sm:p-6">
        <h2 className="font-serif text-xl font-semibold tracking-tight text-foreground">
          {context.profile.display_name}
        </h2>
        <dl className="mt-4 grid gap-4 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              {t('email')}
            </dt>
            <dd className="mt-1 break-all text-foreground">
              {context.user.email ?? ''}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              {t('role')}
            </dt>
            <dd className="mt-1 text-foreground">
              {tRoles(context.role ?? 'member')}
            </dd>
          </div>
          <p className="text-xs text-muted-foreground sm:col-span-2">
            {t('memberSince', {
              date: formatDate(context.profile.created_at, locale),
            })}
          </p>
        </dl>
      </section>

      <section className="rounded-lg border border-border bg-card p-5 sm:p-6">
        <h2 className="font-serif text-xl font-semibold tracking-tight text-foreground">
          {t('exportTitle')}
        </h2>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">
          {t('exportDescription')}
        </p>
        <a
          href="/api/account/export"
          download
          className={buttonVariants({variant: 'outline', size: 'sm', className: 'mt-4'})}
        >
          <Download aria-hidden="true" />
          {t('exportCta')}
        </a>
      </section>

      <DeleteAccountForm locale={locale} username={context.profile.username} />
    </div>
  );
}
