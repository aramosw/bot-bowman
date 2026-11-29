interface ImportMetaEnv {
  /** https://<project-ref>.supabase.co */
  readonly VITE_SUPABASE_URL?: string
  /** Publishable key (sb_publishable_…). Never a secret key. */
  readonly VITE_SUPABASE_PUBLISHABLE_KEY?: string
  /** "1": the coach answers with canned replies (no calls, no spend). */
  readonly VITE_COACH_FAKE?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
