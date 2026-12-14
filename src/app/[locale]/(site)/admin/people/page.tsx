import {hasLocale} from 'next-intl';
import {getTranslations} from 'next-intl/server';
import {routing} from '@/i18n/routing';
import {setRoleAction} from '@/actions/admin';
import {requireAdmin} from '@/lib/auth';
import {formatDate} from '@/lib/format';
import {createClient} from '@/lib/supabase/server';
import {APP_ROLES, type AppRole} from '@/lib/types';
import {Avatar} from '@/components/ui/avatar';
import {Badge} from '@/components/ui/badge';
import {Alert} from '@/components/ui/alert';
import {Button} from '@/components/ui/button';

function first(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

interface ProfileRow {
  id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
  is_demo: boolean;
  created_at: string;
  deleted_at: string | null;
}

export default async function AdminPeoplePage({
  params,
  searchParams,
}: {
  params: Promise<{locale: string}>;
  searchParams: Promise<{done?: string | string[]; error?: string | string[]}>;
}) {
  const {locale} = await params;
  if (!hasLocale(routing.locales, locale)) return null;
  const query = await searchParams;
  await requireAdmin(locale, '/admin/people');

  const [t, tCommon, tRoles, supabase] = await Promise.all([
    getTranslations({locale, namespace: 'Admin.people'}),
    getTranslations({locale, namespace: 'Common'}),
    getTranslations({locale, namespace: 'Roles'}),
    createClient(),
  ]);

  const [profilesResult, rolesResult] = await Promise.all([
    supabase
      .from('profiles')
      .select('id, username, display_name, avatar_url, is_demo, created_at, deleted_at')
      .order('created_at', {ascending: true}),
    supabase.from('user_roles').select('profile_id, role'),
  ]);

  if (profilesResult.error) {
    console.error('Admin people query failed:', profilesResult.error.message);
  }

  const profiles = (profilesResult.data ?? []) as ProfileRow[];
  const roleByProfile = new Map(
    ((rolesResult.data ?? []) as Array<{profile_id: string; role: AppRole}>).map(
      (row) => [row.profile_id, row.role],
    ),
  );

  const flashUpdated = first(query.done) === 'role';
  const hasError = Boolean(first(query.error));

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

        {flashUpdated ? (
          <Alert variant="success" className="mt-6">
            {t('flashUpdated')}
          </Alert>
        ) : null}
        {hasError ? (
          <Alert variant="danger" className="mt-6">
            {t('flashFailed')}
          </Alert>
        ) : null}

        <div className="mt-8 overflow-x-auto rounded-lg border border-border bg-card">
          <table className="w-full min-w-[46rem] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-border text-xs uppercase tracking-wider text-muted-foreground">
                <th className="px-4 py-3 font-medium">{t('columns.person')}</th>
                <th className="px-4 py-3 font-medium">{t('columns.username')}</th>
                <th className="px-4 py-3 font-medium">{t('columns.joined')}</th>
                <th className="px-4 py-3 font-medium">{t('columns.role')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {profiles.map((profile) => {
                const role = roleByProfile.get(profile.id) ?? 'member';
                const deleted = Boolean(profile.deleted_at);
                return (
                  <tr key={profile.id}>
                    <td className="px-4 py-3.5 align-middle">
                      <div className="flex items-center gap-3">
                        <Avatar
                          name={profile.display_name}
                          src={profile.avatar_url}
                          size="sm"
                          alt=""
                        />
                        <div className="min-w-0">
                          <p className="truncate font-medium text-foreground">
                            {deleted ? tCommon('deletedProfile') : profile.display_name}
                          </p>
                          <div className="mt-0.5 flex flex-wrap gap-1">
                            {profile.is_demo ? (
                              <Badge variant="demo">{t('demo')}</Badge>
                            ) : null}
                            {deleted ? (
                              <Badge variant="outline">{t('deleted')}</Badge>
                            ) : null}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3.5 align-middle text-muted-foreground">
                      @{profile.username}
                    </td>
                    <td className="px-4 py-3.5 align-middle text-muted-foreground">
                      {formatDate(profile.created_at, locale)}
                    </td>
                    <td className="px-4 py-3.5 align-middle">
                      <form
                        action={setRoleAction.bind(null, locale, profile.id)}
                        className="flex flex-wrap items-center gap-2"
                      >
                        <label htmlFor={`role-${profile.id}`} className="sr-only">
                          {t('columns.role')}
                        </label>
                        <select
                          id={`role-${profile.id}`}
                          name="role"
                          defaultValue={role}
                          disabled={deleted}
                          className="h-9 rounded-md border border-input bg-card px-3 pr-8 text-sm text-foreground focus-visible:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/25 disabled:opacity-60"
                        >
                          {APP_ROLES.map((roleValue) => (
                            <option key={roleValue} value={roleValue}>
                              {tRoles(roleValue)}
                            </option>
                          ))}
                        </select>
                        {!deleted ? (
                          <Button type="submit" variant="outline" size="sm">
                            {t('save')}
                          </Button>
                        ) : null}
                      </form>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-xs leading-5 text-muted-foreground">
          {t('lastAdminHint')}
        </p>
      </div>
    </div>
  );
}
