import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useRef, useState } from 'react'
import { deleteConversation, newChat, renameConversation } from '../coach/conversation'
import { db } from '../db/db'
import type { Conversation } from '../db/types'
import { confirmAction } from '../lib/confirm'
import { formatDayMonth, today } from '../lib/dates'
import { href, navigate } from '../routes'
import { Icon } from './Icon'

const titleOf = (c: Conversation) => c.title ?? (c.kind === 'chat' ? 'Chat' : 'Debrief')

function RenameField({ conversation, onDone }: { conversation: Conversation; onDone: () => void }) {
  const [text, setText] = useState(titleOf(conversation))
  const done = useRef(false)
  const finish = async (save: boolean) => {
    if (done.current) return
    done.current = true
    if (save) await renameConversation(conversation.id, text)
    onDone()
  }
  return (
    <input
      className="input chat-list__rename"
      aria-label="Chat Name"
      value={text}
      maxLength={80}
      autoFocus
      onFocus={(e) => e.target.select()}
      onChange={(e) => setText(e.target.value)}
      onBlur={() => finish(true)}
      onKeyDown={(e) => {
        if (e.key === 'Enter') finish(true)
        if (e.key === 'Escape') finish(false)
      }}
    />
  )
}

interface MenuProps {
  /** The More button it opens from; the menu floats under it, clear of the list's scrolling. */
  anchor: DOMRect
  onRename: () => void
  onDelete: () => void
  onClose: () => void
}

function RowMenu({ anchor, onRename, onDelete, onClose }: MenuProps) {
  const menu = useRef<HTMLDivElement>(null)
  useEffect(() => {
    // The row's own "more" button toggles the menu itself.
    const away = (e: Event) => {
      const target = e.target as Element
      if (!menu.current?.contains(target) && !target.closest?.('.chat-list__more')) onClose()
    }
    const key = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('pointerdown', away)
    document.addEventListener('keydown', key)
    window.addEventListener('resize', onClose)
    document.addEventListener('scroll', onClose, true)
    return () => {
      document.removeEventListener('pointerdown', away)
      document.removeEventListener('keydown', key)
      window.removeEventListener('resize', onClose)
      document.removeEventListener('scroll', onClose, true)
    }
  }, [onClose])
  return (
    <div className="menu" role="menu" ref={menu} style={{ top: anchor.bottom + 4, left: Math.max(8, anchor.right - 160) }}>
      <button type="button" role="menuitem" className="menu__item" onClick={onRename}>
        <Icon name="pencil" size={16} /> Rename
      </button>
      <button type="button" role="menuitem" className="menu__item menu__item--danger" onClick={onDelete}>
        <Icon name="trash" size={16} /> Delete
      </button>
    </div>
  )
}

/** The last few finished sessions without a debrief yet, newest first, with their template's name. */
export function useReadyToDebrief() {
  return useLiveQuery(async () => {
    const finished = (await db.sessions.orderBy('date').reverse().limit(10).toArray()).filter((s) => s.finishedAt && s.kind !== 'test')
    const templates = new Map((await db.sessionTemplates.toArray()).map((t) => [t.id, t.name]))
    const debriefed = new Set((await db.conversations.where('sessionId').anyOf(finished.map((s) => s.id)).toArray()).map((c) => c.sessionId))
    return finished.filter((s) => !debriefed.has(s.id)).slice(0, 3).map((s) => ({ ...s, name: s.templateId ? templates.get(s.templateId) : undefined }))
  }, [])
}

/** The Coach's list of chats and debriefs (as Claude's sidebar), with New Chat, Rename and Delete. */
export function CoachSidebar({ activeId }: { activeId?: string }) {
  const conversations = useLiveQuery(() => db.conversations.orderBy('createdAt').reverse().toArray(), [])
  const ready = useReadyToDebrief()
  const [menu, setMenu] = useState<{ id: string; anchor: DOMRect }>()
  const [renaming, setRenaming] = useState<string>()

  async function remove(c: Conversation) {
    setMenu(undefined)
    const ok = await confirmAction(`Delete “${titleOf(c)}”? Its messages and any undecided proposals go too.`, { confirmLabel: 'Delete', danger: true })
    if (!ok) return
    await deleteConversation(c.id)
    if (c.id === activeId) navigate({ name: 'coach' })
  }

  return (
    <nav className="chat-side" aria-label="Chats">
      <button className="button chat-side__new" onClick={async () => navigate({ name: 'chat', conversationId: await newChat() })}>
        <Icon name="plus" size={18} /> New Chat
      </button>

      {!!ready?.length && (
        <div className="chat-side__ready">
          <h2 className="chat-side__heading">Ready to Debrief</h2>
          <ul className="plain-list chat-list">
            {ready.map((s) => (
              <li key={s.id} className="chat-list__row">
                <a className="chat-list__link" href={href({ name: 'debrief', sessionId: s.id })}>
                  <span className="chat-list__title">{s.name ?? 'Session'}</span>
                  <span className="chat-list__date">{formatDayMonth(s.date)}</span>
                </a>
              </li>
            ))}
          </ul>
        </div>
      )}

      <h2 className="chat-side__heading">Recents</h2>
      {conversations?.length === 0 && <p className="muted chat-side__empty">No chats yet.</p>}
      <ul className="plain-list chat-list">
        {conversations?.map((c) => (
          <li key={c.id} className={`chat-list__row${c.id === activeId ? ' chat-list__row--active' : ''}`}>
            {renaming === c.id ? (
              <RenameField conversation={c} onDone={() => setRenaming(undefined)} />
            ) : (
              <a className="chat-list__link" href={href({ name: 'chat', conversationId: c.id })} aria-current={c.id === activeId ? 'page' : undefined}>
                <span className="chat-list__title">{titleOf(c)}</span>
                <span className="chat-list__date">{formatDayMonth(today(new Date(c.createdAt)))}</span>
              </a>
            )}
            {renaming !== c.id && (
              <button
                type="button"
                className="icon-button icon-button--small chat-list__more"
                aria-haspopup="menu"
                aria-expanded={menu?.id === c.id}
                title="More"
                onClick={(e) => setMenu(menu?.id === c.id ? undefined : { id: c.id, anchor: e.currentTarget.getBoundingClientRect() })}
              >
                <Icon name="more" size={16} label={`More for ${titleOf(c)}`} />
              </button>
            )}
            {menu?.id === c.id && (
              <RowMenu
                anchor={menu.anchor}
                onClose={() => setMenu(undefined)}
                onRename={() => {
                  setMenu(undefined)
                  setRenaming(c.id)
                }}
                onDelete={() => remove(c)}
              />
            )}
          </li>
        ))}
      </ul>
    </nav>
  )
}
