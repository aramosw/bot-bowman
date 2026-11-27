// Supabase client for auth and sync. Uses the publishable key only: row-level security on every
// table is what keeps the data private. Without the env vars the app runs local-only.
import { createClient, type SupabaseClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

if (key?.startsWith('sb_secret_')) {
  throw new Error('VITE_SUPABASE_PUBLISHABLE_KEY holds a secret key. Use the publishable key (sb_publishable_…).')
}

export const supabase: SupabaseClient | undefined =
  url && key
    ? createClient(url, key, {
        auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
      })
    : undefined
