import {NextResponse, type NextRequest} from 'next/server';
import {getPathname} from '@/i18n/navigation';
import {routing, type AppLocale} from '@/i18n/routing';
import {isSafeNextPath} from '@/lib/paths';
import {createClient} from '@/lib/supabase/server';
import {buildAuthCallbackUrl, getSiteOrigin} from '@/lib/urls-server';

const ENABLED = process.env.NEXT_PUBLIC_GITHUB_OAUTH_ENABLED === 'true';

export async function GET(request: NextRequest) {
  const {searchParams} = request.nextUrl;
  const localeParam = searchParams.get('locale');
  const locale: AppLocale = routing.locales.includes(localeParam as AppLocale)
    ? (localeParam as AppLocale)
    : routing.defaultLocale;
  const nextParam = searchParams.get('next');
  const nextPath = isSafeNextPath(nextParam)
    ? nextParam
    : getPathname({locale, href: '/'});

  if (!ENABLED) {
    return NextResponse.redirect(
      new URL(
        getPathname({
          locale,
          href: {pathname: '/login', query: {error: 'oauth_unavailable'}},
        }),
        await getSiteOrigin(),
      ),
    );
  }

  const redirectTo = await buildAuthCallbackUrl(nextPath);
  const supabase = await createClient();
  const {data, error} = await supabase.auth.signInWithOAuth({
    provider: 'github',
    options: {redirectTo},
  });

  if (error || !data.url) {
    return NextResponse.redirect(
      new URL(
        getPathname({
          locale,
          href: {pathname: '/login', query: {error: 'oauth'}},
        }),
        await getSiteOrigin(),
      ),
    );
  }

  return NextResponse.redirect(data.url);
}
