import 'server-only';

import {createClient} from '@supabase/supabase-js';
import {getSupabasePublicConfig} from './config';

/**
 * Service-role client. Only use this after independently verifying the caller's
 * identity and authority in the same server action/route. Never send the
 * service-role key to the browser.
 */
export function createAdminClient() {
  const {url} = getSupabasePublicConfig();
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!serviceRoleKey) {
    throw new Error(
      'SUPABASE_SERVICE_ROLE_KEY is required for account administrative operations.',
    );
  }

  return createClient(url, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}
