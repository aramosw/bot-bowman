import { setArchived } from '../db/templates'
import type { SessionTemplate } from '../db/types'
import { confirmAction } from '../lib/confirm'
import { navigate } from '../routes'

/** Archive or restore a template (PLAN-7): it leaves the lists, while planned sessions and history keep it. */
export function ArchiveTemplate({ template }: { template: SessionTemplate }) {
  async function archive() {
    const message = `Archive ${template.name}? It leaves the Plan tab and the pickers. Sessions already planned and everything logged stay.`
    if (await confirmAction(message, { confirmLabel: 'Archive' })) {
      await setArchived(template, true)
      navigate({ name: 'plan' })
    }
  }

  return (
    <div className="editor__foot">
      {template.archived ? (
        <>
          <span className="muted">Archived: not in the lists or the pickers.</span>
          <button className="button" onClick={() => setArchived(template, false)}>
            Restore
          </button>
        </>
      ) : (
        <button className="button" onClick={archive}>
          Archive Session
        </button>
      )}
    </div>
  )
}
