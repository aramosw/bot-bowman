import type { ReactNode } from 'react'
import { patch } from '../db/repo'
import type { SessionTemplate } from '../db/types'
import { href } from '../routes'
import { EditableTitle } from './EditableTitle'
import { KIND_LABEL } from './kinds'
import { WaterHeader } from './pool/Water'

/** A template editor's header on the water: back to the Plan, its kind, its name (renamed in place) and a note on glass. */
export function TemplateHeader({ template, note }: { template: SessionTemplate; note?: ReactNode }) {
  return (
    <WaterHeader
      className="template-head"
      back={{ href: href({ name: 'plan' }), label: 'Plan' }}
      eyebrow={
        <>
          <i className={`float float--${template.kind} float--lit`} aria-hidden="true" />
          {KIND_LABEL[template.kind]} Session
        </>
      }
    >
      <h1 className="visually-hidden">{template.name}</h1>
      <EditableTitle label="Session name" value={template.name} onChange={(name) => patch('sessionTemplates', template.id, { name })} />
      {note && <p className="water-note">{note}</p>}
    </WaterHeader>
  )
}
