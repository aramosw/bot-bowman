// In-memory stand-in for the Supabase tables, with the same rules as the migration's trigger:
// rows keyed by id (one user), updates older than the stored row are skipped, every write
// stamps server_updated_at. Used by the sync tests.
import type { RemoteRow } from './mapping'
import type { PulledRow, Remote } from './remote'

export class FakeRemote implements Remote {
  tables = new Map<string, Map<string, PulledRow>>()
  offline = false
  private clock = Date.parse('2026-12-01T00:00:00Z')

  private tick(): string {
    this.clock += 1
    return new Date(this.clock).toISOString()
  }

  rows(table: string): PulledRow[] {
    return [...(this.tables.get(table)?.values() ?? [])]
  }

  async upsert(table: string, rows: RemoteRow[]): Promise<void> {
    if (this.offline) throw new Error('Failed to fetch')
    const t = this.tables.get(table) ?? new Map<string, PulledRow>()
    this.tables.set(table, t)
    for (const row of rows) {
      const old = t.get(row.id)
      if (old && Number(row.updated_at) < Number(old.updated_at)) continue
      t.set(row.id, { ...old, ...row, server_updated_at: this.tick() } as PulledRow)
    }
  }

  async pullSince(table: string, after: string | undefined, limit: number): Promise<PulledRow[]> {
    if (this.offline) throw new Error('Failed to fetch')
    return this.rows(table)
      .filter((r) => !after || r.server_updated_at > after)
      .sort((a, b) => a.server_updated_at.localeCompare(b.server_updated_at) || a.id.localeCompare(b.id))
      .slice(0, limit)
  }
}
