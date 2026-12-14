import 'server-only';

import {createServerClient} from '@supabase/ssr';
import {cookies} from 'next/headers';
import {getSupabasePublicConfig} from './config';

/**
 * Request-scoped Supabase client using the signed-in user's session.
 * Authorization is always enforced by Postgres RLS; server code never assumes
 * that hiding a route is sufficient protection.
 */
export async function createClient() {
  const cookieStore = await cookies();
  const {url, anonKey} = getSupabasePublicConfig();

  return createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({name, value, options}) => {
            cookieStore.set(name, value, options);
          });
        } catch {
          // Server Components cannot write cookies. The proxy refreshes the
          // session, and mutations run in Server Actions / Route Handlers.
        }
      },
    },
  });
}
