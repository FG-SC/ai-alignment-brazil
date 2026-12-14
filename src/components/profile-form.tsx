'use client';

import {useTranslations} from 'next-intl';
import {useRouter} from 'next/navigation';
import {useEffect} from 'react';
import {updateProfileAction} from '@/actions/profile';
import {initialActionState} from '@/lib/action-state';
import {useServerActionForm} from '@/lib/use-server-action-form';
import {Avatar} from '@/components/ui/avatar';
import {Alert} from '@/components/ui/alert';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {Label} from '@/components/ui/label';
import {Textarea} from '@/components/ui/textarea';
import {FieldError} from '@/components/auth/field-error';

export interface ProfileFormInitial {
  display_name: string;
  username: string;
  bio: string;
  location: string;
  affiliation: string;
  research_interests: string[];
  github_url: string;
  website_url: string;
  linkedin_url: string;
  avatar_url: string | null;
}

export function ProfileForm({
  locale,
  email,
  initial,
}: {
  locale: string;
  email: string;
  initial: ProfileFormInitial;
}) {
  const t = useTranslations('Settings.profile');
  const tCommon = useTranslations('Common');
  const router = useRouter();
  const {state, pending, handleSubmit} = useServerActionForm(
    updateProfileAction.bind(null, locale),
    initialActionState,
  );
  const errors = state.fieldErrors ?? {};

  useEffect(() => {
    if (state.ok) router.refresh();
  }, [state, router]);

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-6">
      {state.error ? <Alert variant="danger">{state.error}</Alert> : null}
      {state.ok && state.message ? (
        <Alert variant="success">{state.message}</Alert>
      ) : null}

      <section className="rounded-lg border border-border bg-card p-5 sm:p-6">
        <h2 className="font-serif text-xl font-semibold tracking-tight text-foreground">
          {t('avatarTitle')}
        </h2>
        <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-center">
          <Avatar
            name={initial.display_name}
            src={initial.avatar_url}
            size="xl"
            alt=""
          />
          <div className="min-w-0 flex-1">
            <Label htmlFor="profile-avatar">{t('avatarFile')}</Label>
            <input
              id="profile-avatar"
              name="avatar"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="mt-2 block w-full cursor-pointer rounded-md border border-input bg-card text-sm text-muted-foreground file:mr-3 file:border-0 file:border-r file:border-border file:bg-muted file:px-3.5 file:py-2.5 file:text-sm file:font-medium file:text-foreground hover:file:bg-[#e9e5db]"
              aria-invalid={errors.avatar ? true : undefined}
              aria-describedby="profile-avatar-hint"
            />
            <p id="profile-avatar-hint" className="mt-1.5 text-xs leading-5 text-muted-foreground">
              {t('avatarHint')}
            </p>
            <FieldError id="profile-avatar-error" message={errors.avatar} />
          </div>
        </div>
      </section>

      <section className="rounded-lg border border-border bg-card p-5 sm:p-6">
        <h2 className="font-serif text-xl font-semibold tracking-tight text-foreground">
          {t('title')}
        </h2>
        <div className="mt-5 space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="profile-display-name">{t('displayName')}</Label>
              <Input
                id="profile-display-name"
                name="display_name"
                defaultValue={initial.display_name}
                maxLength={80}
                className="mt-2"
                aria-invalid={errors.display_name ? true : undefined}
                aria-describedby={
                  errors.display_name ? 'profile-display-name-error' : undefined
                }
              />
              <FieldError
                id="profile-display-name-error"
                message={errors.display_name}
              />
            </div>
            <div>
              <Label htmlFor="profile-username">{t('username')}</Label>
              <Input
                id="profile-username"
                name="username"
                defaultValue={initial.username}
                autoCapitalize="none"
                spellCheck={false}
                className="mt-2"
                aria-invalid={errors.username ? true : undefined}
                aria-describedby={
                  errors.username ? 'profile-username-error' : 'profile-username-hint'
                }
              />
              {errors.username ? (
                <FieldError id="profile-username-error" message={errors.username} />
              ) : (
                <p
                  id="profile-username-hint"
                  className="mt-1.5 text-xs leading-5 text-muted-foreground"
                >
                  {t('usernameHint')}
                </p>
              )}
            </div>
          </div>

          <div>
            <Label htmlFor="profile-bio">{t('bio')}</Label>
            <Textarea
              id="profile-bio"
              name="bio"
              defaultValue={initial.bio}
              rows={4}
              maxLength={600}
              className="mt-2"
              aria-invalid={errors.bio ? true : undefined}
              aria-describedby={errors.bio ? 'profile-bio-error' : 'profile-bio-hint'}
            />
            {errors.bio ? (
              <FieldError id="profile-bio-error" message={errors.bio} />
            ) : (
              <p id="profile-bio-hint" className="mt-1.5 text-xs leading-5 text-muted-foreground">
                {t('bioHint')}
              </p>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="profile-location">{t('location')}</Label>
              <Input
                id="profile-location"
                name="location"
                defaultValue={initial.location}
                maxLength={120}
                className="mt-2"
                aria-invalid={errors.location ? true : undefined}
                aria-describedby={errors.location ? 'profile-location-error' : undefined}
              />
              <FieldError id="profile-location-error" message={errors.location} />
            </div>
            <div>
              <Label htmlFor="profile-affiliation">{t('affiliation')}</Label>
              <Input
                id="profile-affiliation"
                name="affiliation"
                defaultValue={initial.affiliation}
                maxLength={160}
                className="mt-2"
                aria-invalid={errors.affiliation ? true : undefined}
                aria-describedby={
                  errors.affiliation ? 'profile-affiliation-error' : undefined
                }
              />
              <FieldError id="profile-affiliation-error" message={errors.affiliation} />
            </div>
          </div>

          <div>
            <Label htmlFor="profile-interests">{t('interests')}</Label>
            <Input
              id="profile-interests"
              name="research_interests"
              defaultValue={initial.research_interests.join(', ')}
              className="mt-2"
              aria-invalid={errors.research_interests ? true : undefined}
              aria-describedby={
                errors.research_interests
                  ? 'profile-interests-error'
                  : 'profile-interests-hint'
              }
            />
            {errors.research_interests ? (
              <FieldError
                id="profile-interests-error"
                message={errors.research_interests}
              />
            ) : (
              <p
                id="profile-interests-hint"
                className="mt-1.5 text-xs leading-5 text-muted-foreground"
              >
                {t('interestsHint')}
              </p>
            )}
          </div>
        </div>
      </section>

      <section className="rounded-lg border border-border bg-card p-5 sm:p-6">
        <h2 className="font-serif text-xl font-semibold tracking-tight text-foreground">
          {t('links') ?? ''}
        </h2>
        <div className="mt-5 space-y-5">
          <div>
            <Label htmlFor="profile-github">{t('githubUrl')}</Label>
            <Input
              id="profile-github"
              name="github_url"
              type="url"
              inputMode="url"
              defaultValue={initial.github_url}
              placeholder="https://github.com/…"
              className="mt-2"
              aria-invalid={errors.github_url ? true : undefined}
              aria-describedby={errors.github_url ? 'profile-github-error' : undefined}
            />
            <FieldError id="profile-github-error" message={errors.github_url} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="profile-website">{t('websiteUrl')}</Label>
              <Input
                id="profile-website"
                name="website_url"
                type="url"
                inputMode="url"
                defaultValue={initial.website_url}
                placeholder="https://…"
                className="mt-2"
                aria-invalid={errors.website_url ? true : undefined}
                aria-describedby={
                  errors.website_url ? 'profile-website-error' : undefined
                }
              />
              <FieldError id="profile-website-error" message={errors.website_url} />
            </div>
            <div>
              <Label htmlFor="profile-linkedin">{t('linkedinUrl')}</Label>
              <Input
                id="profile-linkedin"
                name="linkedin_url"
                type="url"
                inputMode="url"
                defaultValue={initial.linkedin_url}
                placeholder="https://www.linkedin.com/…"
                className="mt-2"
                aria-invalid={errors.linkedin_url ? true : undefined}
                aria-describedby={
                  errors.linkedin_url ? 'profile-linkedin-error' : undefined
                }
              />
              <FieldError id="profile-linkedin-error" message={errors.linkedin_url} />
            </div>
          </div>
        </div>
        <div className="mt-5 border-t border-border pt-5">
          <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
            {t('emailLabel')}
          </p>
          <p className="mt-1.5 text-sm text-foreground">{email}</p>
          <p className="mt-1 text-xs leading-5 text-muted-foreground">
            {t('emailHint')}
          </p>
        </div>
      </section>

      <div className="flex justify-end">
        <Button type="submit" size="lg" disabled={pending}>
          {pending ? tCommon('saving') : t('save')}
        </Button>
      </div>
    </form>
  );
}
