import {getTranslations} from 'next-intl/server';
import {signInDemoAction} from '@/actions/auth';
import {isSafeNextPath} from '@/lib/paths';
import {DEMO_PASSWORD} from '@/lib/site';
import {isDemoMode} from '@/lib/supabase/config';

const demoRoles = [
  {role: 'admin', labelKey: 'demoAdmin'},
  {role: 'moderator', labelKey: 'demoModerator'},
  {role: 'member', labelKey: 'demoMember'},
] as const;

export async function DemoAccounts({
  locale,
  next,
}: {
  locale: string;
  next?: string;
}) {
  if (!isDemoMode()) return null;
  const t = await getTranslations({locale, namespace: 'Auth.login'});
  const safeNext = isSafeNextPath(next) ? next : undefined;

  return (
    <section className="mt-6 rounded-lg border border-dashed border-[#d3ccbe] bg-[#faf8f3] p-5 sm:p-6">
      <p className="eyebrow">{t('demoTitle')}</p>
      <p className="mt-2 text-xs leading-5 text-muted-foreground">
        {t('demoDescription')}
      </p>
      <div className="mt-4 flex flex-col gap-2">
        {demoRoles.map((item) => (
          <form
            key={item.role}
            action={signInDemoAction.bind(null, locale)}
          >
            <input type="hidden" name="role" value={item.role} />
            {safeNext ? <input type="hidden" name="next" value={safeNext} /> : null}
            <button
              type="submit"
              className="inline-flex h-9 w-full items-center justify-center rounded-md border border-border bg-card px-3 text-sm font-medium text-foreground transition-colors hover:bg-muted"
            >
              {t(item.labelKey)}
            </button>
          </form>
        ))}
      </div>
      <p className="mt-4 font-mono text-[0.7rem] leading-5 text-muted-foreground">
        {t('demoPasswordHint', {password: DEMO_PASSWORD})}
      </p>
    </section>
  );
}
