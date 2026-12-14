import {createServerClient} from '@supabase/ssr';
import {NextResponse, type NextRequest} from 'next/server';
import {getSupabasePublicConfig} from './config';

/**
 * Refresh the auth session on every dynamic request and pass the updated
 * cookies along. Route/page authorization is still checked in pages and
 * server actions because Proxy matchers are easy to accidentally bypass.
 */
export async function updateSession(request: NextRequest) {
  const {url, anonKey} = getSupabasePublicConfig();
  let response = NextResponse.next({request});

  const supabase = createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({name, value}) => {
          request.cookies.set(name, value);
        });
        response = NextResponse.next({request});
        cookiesToSet.forEach(({name, value, options}) => {
          response.cookies.set(name, value, options);
        });
      },
    },
  });

  // Do not remove: this call refreshes an expired access token when possible.
  await supabase.auth.getUser();

  return response;
}
