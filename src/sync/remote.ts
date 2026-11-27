// The server side of sync, behind a small interface so the engine can be tested without Supabase.
import type { SupabaseClient } from '@supabase/supabase-js'
import type { RemoteRow } from './mapping'

export interface PulledRow extends Record<string, unknown> {
  id: string
  updated_at: number | string
  deleted: boolean
  server_updated_at: string
}

export interface Remote {
  /** Insert or update by (user, id). The server skips updates older than its stored row. */
  upsert(table: string, rows: RemoteRow[]): Promise<void>
  /** The user's rows changed after `after` (exclusive), oldest first. */
  pullSince(table: string, after: string | undefined, limit: number): Promise<PulledRow[]>
}

function explain(table: string, error: { message: string; code?: string }): Error {
  if (error.code === 'PGRST205' || error.code === '42P01') {
    return new Error(`Table ${table} doesn't exist on the server yet: apply the Supabase migration.`)
  }
  return new Error(`${table}: ${error.message}`)
}

export function supabaseRemote(client: SupabaseClient): Remote {
  return {
    async upsert(table, rows) {
      const { error } = await client.from(table).upsert(rows, { onConflict: 'user_id,id' })
      if (error) throw explain(table, error)
    },
    async pullSince(table, after, limit) {
      let query = client.from(table).select('*').order('server_updated_at').order('id').limit(limit)
      if (after) query = query.gt('server_updated_at', after)
      const { data, error } = await query
      if (error) throw explain(table, error)
      return (data ?? []) as PulledRow[]
    },
  }
}
