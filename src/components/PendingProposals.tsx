import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db/db'
import { href } from '../routes'

/** DASH-7: how many coach proposals wait for a decision, linking to the Coach tab. Hidden at zero. */
export function PendingProposals() {
  const count = useLiveQuery(() => db.proposals.where('status').equals('pending').count(), [])
  if (!count) return null
  return (
    <a className="card pending-proposals" href={href({ name: 'coach' })}>
      <span className="display num">{count}</span>
      <span>Pending Proposal{count === 1 ? '' : 's'}</span>
    </a>
  )
}
