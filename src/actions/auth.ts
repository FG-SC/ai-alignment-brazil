'use server';

import {getTranslations} from 'next-intl/server';
import {redirect} from 'next/navigation';
import {getPathname} from '@/i18n/navigation';
import {routing, type AppLocale} from '@/i18n/routing';
import type {ActionState} from '@/lib/action-state';
import {createClient} from '@/lib/supabase/server';
import {isSafeNextPath} from '@/lib/paths';
import {buildAuthCallbackUrl} from '@/lib/urls-server';
import {DEMO_ACCOUNTS, type DemoAccountRole} from '@/lib/demo';
import {DEMO_PASSWORD} from '@/lib/site';
import {isDemoMode} from '@/lib/supabase/config';
import {
  fieldErrorsFromZod,
  emailOnlySchema,
  resetPasswordSchema,
  signInSchema,
  signUpSchema,
} from '@/lib/validation';

function resolveLocale(locale: string): AppLocale {
  return routing.locales.includes(locale as AppLocale)
    ? (locale as AppLocale)
    : routing.defaultLocale;
}

async function translations(locale: string) {
  const safeLocale = resolveLocale(locale);
  const [errors, validation] = await Promise.all([
    getTranslations({locale: safeLocale, namespace: 'Errors'}),
    getTranslations({locale: safeLocale, namespace: 'Validation'}),
  ]);
  return {errors, validation, locale: safeLocale};
}

function authErrorMessage(
  error: {message?: string; status?: number; code?: string} | null | undefined,
  errors: Awaited<ReturnType<typeof translations>>['errors'],
) {
  const message = (error?.message || '').toLowerCase();
  const code = (error?.code || '').toLowerCase();
  if (code === 'invalid_credentials' || message.includes('invalid login credentials')) {
    return errors('invalidCredentials');
  }
  if (code === 'email_not_confirmed' || message.includes('email not confirmed')) {
    return errors('emailNotConfirmed');
  }
  if (
    code === 'user_already_exists' ||
    code === 'email_exists' ||
    message.includes('already registered') ||
    message.includes('already exists') ||
    message.includes('user already exists')
  ) {
    return errors('userExists');
  }
  if (
    error?.status === 429 ||
    code.includes('rate_limit') ||
    message.includes('rate limit') ||
    message.includes('too many')
  ) {
    return errors('rateLimited');
  }
  if (message.includes('password')) {
    return errors('generic');
  }
  return errors('generic');
}

export async function signInAction(
  locale: string,
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const {errors: tErrors, validation: tValidation, locale: safeLocale} =
    await translations(locale);

  const parsed = signInSchema.safeParse({
    email: String(formData.get('email') ?? ''),
    password: String(formData.get('password') ?? ''),
  });

  if (!parsed.success) {
    return {
      ok: false,
      error: tErrors('invalidFields'),
      fieldErrors: fieldErrorsFromZod(parsed.error, (key) =>
        tValidation(key),
      ),
    };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
  });

  if (error) {
    console.error('Sign-in failed:', {
      status: error.status,
      code: error.code,
      message: error.message,
    });
    return {ok: false, error: authErrorMessage(error, tErrors)};
  }

  const requestedNext = formData.get('next');
  if (typeof requestedNext === 'string' && isSafeNextPath(requestedNext)) {
    redirect(requestedNext);
  }
  redirect(getPathname({locale: safeLocale, href: '/'}));
}

export async function signUpAction(
  locale: string,
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const {errors: tErrors, validation: tValidation, locale: safeLocale} =
    await translations(locale);

  const parsed = signUpSchema.safeParse({
    display_name: String(formData.get('display_name') ?? ''),
    username: String(formData.get('username') ?? ''),
    email: String(formData.get('email') ?? ''),
    password: String(formData.get('password') ?? ''),
  });

  if (!parsed.success) {
    return {
      ok: false,
      error: tErrors('invalidFields'),
      fieldErrors: fieldErrorsFromZod(parsed.error, (key) =>
        tValidation(key),
      ),
    };
  }

  const supabase = await createClient();

  // Give the visitor a field-level error before creating an auth user.
  const { data: existingUsername } = await supabase
    .from('profiles')
    .select('id')
    .eq('username', parsed.data.username)
    .maybeSingle();

  if (existingUsername) {
    return {
      ok: false,
      fieldErrors: {username: tErrors('usernameTaken')},
    };
  }

  const verifyPath = getPathname({
    locale: safeLocale,
    href: {
      pathname: '/verify-email',
      query: {email: parsed.data.email},
    },
  });
  // The callback logs the user in and lands on home after confirmation.
  const emailRedirectTo = await buildAuthCallbackUrl(
    getPathname({locale: safeLocale, href: '/'}),
  );

  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      emailRedirectTo,
      data: {
        display_name: parsed.data.display_name,
        username: parsed.data.username,
        locale: safeLocale,
        language: safeLocale,
      },
    },
  });

  if (error) {
    console.error('Sign-up failed:', {
      status: error.status,
      code: error.code,
      message: error.message,
    });
    return {ok: false, error: authErrorMessage(error, tErrors)};
  }

  if (data.session) {
    redirect(getPathname({locale: safeLocale, href: '/'}));
  }

  redirect(verifyPath);
}

export async function forgotPasswordAction(
  locale: string,
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const {errors: tErrors, validation: tValidation, locale: safeLocale} =
    await translations(locale);

  const parsed = emailOnlySchema.safeParse({
    email: String(formData.get('email') ?? ''),
  });

  if (!parsed.success) {
    return {
      ok: false,
      fieldErrors: fieldErrorsFromZod(parsed.error, (key) =>
        tValidation(key),
      ),
    };
  }

  const nextPath = getPathname({
    locale: safeLocale,
    href: '/reset-password',
  });
  const redirectTo = await buildAuthCallbackUrl(nextPath);

  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(
    parsed.data.email,
    {redirectTo},
  );

  if (error) {
    const message = (error.message || '').toLowerCase();
    if (error.status === 429 || message.includes('rate limit') || message.includes('too many')) {
      return {ok: false, error: tErrors('rateLimited')};
    }
    return {ok: false, error: tErrors('emailSendFailed')};
  }

  return {ok: true};
}

export async function resetPasswordAction(
  locale: string,
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const {errors: tErrors, validation: tValidation, locale: safeLocale} =
    await translations(locale);
  const tAuth = await getTranslations({locale: safeLocale, namespace: 'Auth.reset'});

  const parsed = resetPasswordSchema.safeParse({
    password: String(formData.get('password') ?? ''),
  });

  if (!parsed.success) {
    return {
      ok: false,
      fieldErrors: fieldErrorsFromZod(parsed.error, (key) =>
        tValidation(key),
      ),
    };
  }

  const supabase = await createClient();
  const {
    data: {user},
  } = await supabase.auth.getUser();

  if (!user) {
    return {ok: false, error: tAuth('invalidLink')};
  }

  const { error } = await supabase.auth.updateUser({
    password: parsed.data.password,
  });

  if (error) {
    const message = (error.message || '').toLowerCase();
    if (error.status === 429 || message.includes('rate limit') || message.includes('too many')) {
      return {ok: false, error: tErrors('rateLimited')};
    }
    return {ok: false, error: tErrors('generic')};
  }

  await supabase.auth.signOut();
  redirect(
    getPathname({
      locale: safeLocale,
      href: {pathname: '/login', query: {reset: '1'}},
    }),
  );
}

export async function resendVerificationAction(
  locale: string,
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const {errors: tErrors, validation: tValidation, locale: safeLocale} =
    await translations(locale);
  const tAuth = await getTranslations({
    locale: safeLocale,
    namespace: 'Auth.verify',
  });

  const parsed = emailOnlySchema.safeParse({
    email: String(formData.get('email') ?? ''),
  });

  if (!parsed.success) {
    return {
      ok: false,
      fieldErrors: fieldErrorsFromZod(parsed.error, (key) =>
        tValidation(key),
      ),
    };
  }

  const emailRedirectTo = await buildAuthCallbackUrl(
    getPathname({locale: safeLocale, href: '/'}),
  );

  const supabase = await createClient();
  const { error } = await supabase.auth.resend({
    type: 'signup',
    email: parsed.data.email,
    options: {emailRedirectTo},
  });

  if (error) {
    const message = (error.message || '').toLowerCase();
    if (error.status === 429 || message.includes('rate limit') || message.includes('too many')) {
      return {ok: false, error: tErrors('rateLimited')};
    }
    return {ok: false, error: tErrors('emailSendFailed')};
  }

  return {ok: true, message: tAuth('resendSuccess')};
}

export async function signInDemoAction(locale: string, formData: FormData) {
  const safeLocale = resolveLocale(locale);
  if (!isDemoMode()) {
    redirect(
      getPathname({
        locale: safeLocale,
        href: {pathname: '/login', query: {error: 'callback'}},
      }),
    );
  }

  const role = String(formData.get('role') ?? '');
  if (!(role in DEMO_ACCOUNTS)) {
    redirect(getPathname({locale: safeLocale, href: '/login'}));
  }

  const supabase = await createClient();
  const {error} = await supabase.auth.signInWithPassword({
    email: DEMO_ACCOUNTS[role as DemoAccountRole],
    password: DEMO_PASSWORD,
  });

  if (error) {
    redirect(
      getPathname({
        locale: safeLocale,
        href: {pathname: '/login', query: {error: 'callback'}},
      }),
    );
  }

  const requestedNext = formData.get('next');
  if (typeof requestedNext === 'string' && isSafeNextPath(requestedNext)) {
    redirect(requestedNext);
  }
  redirect(getPathname({locale: safeLocale, href: '/'}));
}

export async function signOutAction(locale: string, _formData?: FormData) {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect(getPathname({locale: resolveLocale(locale), href: '/'}));
}
