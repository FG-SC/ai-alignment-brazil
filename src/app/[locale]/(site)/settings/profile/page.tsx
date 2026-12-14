import type {Metadata} from 'next';
import {hasLocale} from 'next-intl';
import {getTranslations} from 'next-intl/server';
import {routing} from '@/i18n/routing';
import {requireProfile} from '@/lib/auth';
import {ProfileForm} from '@/components/profile-form';

export async function generateMetadata({
  params,
}: {
  params: Promise<{locale: string}>;
}): Promise<Metadata> {
  const {locale} = await params;
  const t = await getTranslations({locale, namespace: 'Settings.nav'});
  return {title: t('profile'), robots: {index: false, follow: false}};
}

export default async function SettingsProfilePage({
  params,
}: {
  params: Promise<{locale: string}>;
}) {
  const {locale} = await params;
  if (!hasLocale(routing.locales, locale)) return null;
  const context = await requireProfile(locale, '/settings/profile');
  const profile = context.profile;

  return (
    <ProfileForm
      locale={locale}
      email={context.user.email ?? ''}
      initial={{
        display_name: profile.display_name,
        username: profile.username,
        bio: profile.bio ?? '',
        location: profile.location ?? '',
        affiliation: profile.affiliation ?? '',
        research_interests: profile.research_interests ?? [],
        github_url: profile.github_url ?? '',
        website_url: profile.website_url ?? '',
        linkedin_url: profile.linkedin_url ?? '',
        avatar_url: profile.avatar_url,
      }}
    />
  );
}
