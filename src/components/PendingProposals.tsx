import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db/db'
import { href } from '../routes'
import { Icon } from './Icon'

/** DASH-7: how many coach proposals wait for a decision, linking to the Coach tab. Hidden at zero. */
export function PendingProposals() {
  const count = useLiveQuery(() => db.proposals.where('status').equals('pending').count(), [])
  if (!count) return null
  return (
    <a className="card link-card" href={href({ name: 'coach' })}>
      <span className="link-card__icon">
        <Icon name="chat" size={20} />
      </span>
      <span className="link-card__text">
        <b>
          {count} proposal{count === 1 ? '' : 's'} from the coach
        </b>
        <span>Waiting for you to decide</span>
      </span>
      <Icon name="chevronRight" size={18} />
    </a>
  )
}
