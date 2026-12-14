import {
  FileText,
  Flag,
  PencilLine,
  ShieldAlert,
  Users,
} from 'lucide-react';
import {hasLocale} from 'next-intl';
import {getTranslations} from 'next-intl/server';
import {Link} from '@/i18n/navigation';
import {routing} from '@/i18n/routing';
import {requireStaff} from '@/lib/auth';
import {formatNumber} from '@/lib/format';
import {createClient} from '@/lib/supabase/server';

export default async function AdminOverviewPage({
  params,
}: {
  params: Promise<{locale: string}>;
}) {
  const {locale} = await params;
  if (!hasLocale(routing.locales, locale)) return null;
  await requireStaff(locale, '/admin');

  const [t, supabase] = await Promise.all([
    getTranslations({locale, namespace: 'Admin.overview'}),
    createClient(),
  ]);

  const [statsResult, usersResult, draftsResult, reportsResult, sensitiveResult] =
    await Promise.all([
      supabase.rpc('public_site_stats'),
      supabase
        .from('profiles')
        .select('id', {count: 'exact', head: true})
        .is('deleted_at', null),
      supabase
        .from('posts')
        .select('id', {count: 'exact', head: true})
        .eq('status', 'draft')
        .is('deleted_at', null),
      supabase
        .from('reports')
        .select('id', {count: 'exact', head: true})
        .eq('status', 'open'),
      supabase
        .from('experiments')
        .select('post_id', {count: 'exact', head: true})
        .eq('sensitive', true)
        .is('sensitive_approved_at', null),
    ]);

  const publicStats = (statsResult.data ?? {articles: 0, experiments: 0}) as {
    articles?: number;
    experiments?: number;
  };
  const articles = Number(publicStats.articles ?? 0);
  const experiments = Number(publicStats.experiments ?? 0);
  const openReports = reportsResult.count ?? 0;
  const pendingSensitive = sensitiveResult.count ?? 0;

  const stats = [
    {
      label: t('stats.users'),
      value: formatNumber(usersResult.count ?? 0, locale),
      Icon: Users,
    },
    {
      label: t('stats.published'),
      value: formatNumber(articles + experiments, locale),
      Icon: FileText,
    },
    {
      label: t('stats.drafts'),
      value: formatNumber(draftsResult.count ?? 0, locale),
      Icon: PencilLine,
    },
    {
      label: t('stats.openReports'),
      value: formatNumber(openReports, locale),
      Icon: Flag,
    },
    {
      label: t('stats.pendingSensitive'),
      value: formatNumber(pendingSensitive, locale),
      Icon: ShieldAlert,
    },
  ];

  return (
    <div className="page-shell py-10 sm:py-14">
      <div className="mx-auto max-w-5xl">
        <p className="eyebrow">{t('eyebrow')}</p>
        <h1 className="mt-2 font-serif text-4xl font-semibold leading-tight tracking-[-0.025em] text-foreground">
          {t('title')}
        </h1>
        <p className="mt-3 max-w-2xl text-pretty text-sm leading-6 text-muted-foreground">
          {t('description')}
        </p>

        <div className="mt-8 grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-border bg-border sm:grid-cols-3 lg:grid-cols-5">
          {stats.map(({label, value, Icon}) => (
            <div key={label} className="bg-card p-4 sm:p-5">
              <div className="flex items-center justify-between gap-2">
                <span className="eyebrow leading-5">{label}</span>
                <Icon
                  aria-hidden="true"
                  className="h-4 w-4 shrink-0 text-muted-foreground"
                />
              </div>
              <p className="mt-4 font-serif text-3xl font-semibold leading-none text-foreground">
                {value}
              </p>
            </div>
          ))}
        </div>

        <section className="mt-8 rounded-lg border border-border bg-card p-5 sm:p-6">
          <h2 className="font-serif text-2xl font-semibold tracking-tight text-foreground">
            {t('reviewQueue')}
          </h2>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">
            {t('reviewQueueDescription')}
          </p>

          {openReports === 0 && pendingSensitive === 0 ? (
            <p className="mt-5 text-sm text-muted-foreground">{t('noQueue')}</p>
          ) : (
            <div className="mt-5 space-y-3">
              {openReports > 0 ? (
                <div className="flex flex-col gap-3 rounded-md border border-border bg-background p-4 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-sm font-medium text-foreground">
                    {t('openReports', {count: openReports})}
                  </p>
                  <Link
                    href="/admin/reports"
                    className="text-sm font-medium text-primary underline-offset-4 hover:underline"
                  >
                    {t('goToReports')}
                  </Link>
                </div>
              ) : null}
              {pendingSensitive > 0 ? (
                <div className="flex flex-col gap-3 rounded-md border border-border bg-background p-4 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-sm font-medium text-foreground">
                    {t('pendingSensitive', {count: pendingSensitive})}
                  </p>
                  <Link
                    href="/admin/content"
                    className="text-sm font-medium text-primary underline-offset-4 hover:underline"
                  >
                    {t('goToContent')}
                  </Link>
                </div>
              ) : null}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
