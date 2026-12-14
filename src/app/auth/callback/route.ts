import type {EmailOtpType} from '@supabase/supabase-js';
import {NextResponse, type NextRequest} from 'next/server';
import {getPathname} from '@/i18n/navigation';
import {routing, type AppLocale} from '@/i18n/routing';
import {isSafeNextPath} from '@/lib/paths';
import {createClient} from '@/lib/supabase/server';
import {getSiteOrigin} from '@/lib/urls-server';

function inferLocale(nextPath: string | null): AppLocale {
  if (nextPath) {
    for (const locale of routing.locales) {
      if (locale === routing.defaultLocale) continue;
      if (
        nextPath === `/${locale}` ||
        nextPath.startsWith(`/${locale}/`) ||
        nextPath.startsWith(`/${locale}?`)
      ) {
        return locale;
      }
    }
  }
  return routing.defaultLocale;
}

export async function GET(request: NextRequest) {
  const {searchParams} = request.nextUrl;
  const code = searchParams.get('code');
  const tokenHash = searchParams.get('token_hash');
  const type = searchParams.get('type') as EmailOtpType | null;
  const nextParam = searchParams.get('next');
  const nextPath = isSafeNextPath(nextParam) ? nextParam : null;
  const locale = inferLocale(nextPath);

  const supabase = await createClient();
  let error: {message?: string} | null = null;

  if (code) {
    const result = await supabase.auth.exchangeCodeForSession(code);
    error = result.error;
  } else if (tokenHash && type) {
    const result = await supabase.auth.verifyOtp({
      token_hash: tokenHash,
      type,
    });
    error = result.error;
  } else {
    error = {message: 'Missing authentication code'};
  }

  // In standalone/container deployments HOSTNAME=0.0.0.0 can make
  // request.nextUrl.origin resolve to http://0.0.0.0:3000. Prefer the
  // configured canonical origin (or forwarded host) for browser redirects.
  const origin = await getSiteOrigin();

  if (error) {
    const loginPath = getPathname({
      locale,
      href: {pathname: '/login', query: {error: 'callback'}},
    });
    return NextResponse.redirect(new URL(loginPath, origin));
  }

  const destination =
    nextPath ||
    getPathname({
      locale,
      href: '/',
    });

  return NextResponse.redirect(new URL(destination, origin));
}
