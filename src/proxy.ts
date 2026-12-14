import createMiddleware from 'next-intl/middleware';
import {type NextRequest} from 'next/server';
import {routing} from '@/i18n/routing';
import {updateSession} from '@/lib/supabase/proxy';

const handleI18nRouting = createMiddleware(routing);

export async function proxy(request: NextRequest) {
  const {pathname} = request.nextUrl;

  // API routes and auth callbacks are not locale-prefixed. They still need
  // Supabase session refresh so server-side exports and OAuth exchanges work.
  if (pathname.startsWith('/api') || pathname.startsWith('/auth')) {
    return updateSession(request);
  }

  const authResponse = await updateSession(request);
  const response = handleI18nRouting(request);

  // Preserve refreshed Supabase cookies alongside a locale rewrite/redirect.
  for (const cookie of authResponse.cookies.getAll()) {
    response.cookies.set(cookie);
  }

  return response;
}

export const config = {
  matcher: [
    // Skip static files, image optimizer and metadata routes. Auth cookies are
    // still refreshed for pages and server functions.
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|txt|xml|json|webmanifest)$).*)',
  ],
};
