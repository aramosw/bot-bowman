// The water at the top of every app screen: the app bar, then whatever the screen puts on the water
// (its kicker, title and controls). The app bar owns the water, so the tiles and caustics run on
// unbroken; a screen fills the space below the bar with <WaterHeader>, which renders into it.
import { createContext, useContext, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

interface Slot {
  slot: HTMLElement | null
  setSlot: (el: HTMLElement | null) => void
}

const WaterSlot = createContext<Slot>({ slot: null, setSlot: () => {} })

export function WaterProvider({ children }: { children: ReactNode }) {
  const [slot, setSlot] = useState<HTMLElement | null>(null)
  return <WaterSlot.Provider value={{ slot, setSlot }}>{children}</WaterSlot.Provider>
}

/** The element the app bar keeps below itself, for the screen's header. */
export function useWaterSlotRef() {
  return useContext(WaterSlot).setSlot
}

/** Two drifting layers of caustics over the tiles (styles/pool.css), as on the landing page. */
export function Caustics() {
  return (
    <div className="caustics" aria-hidden="true">
      <div className="caustics__a" />
      <div className="caustics__b" />
    </div>
  )
}

interface HeaderProps {
  /** Small capitals above the title: where this sits (block, week, session kind). */
  eyebrow?: ReactNode
  title?: ReactNode
  children?: ReactNode
  className?: string
}

/** The screen's own header, on the water under the app bar. */
export function WaterHeader({ eyebrow, title, children, className }: HeaderProps) {
  const { slot } = useContext(WaterSlot)
  if (!slot) return null
  return createPortal(
    <div className={`water-head${className ? ` ${className}` : ''}`}>
      {(eyebrow || title) && (
        <div className="water-head__title">
          {eyebrow && <p className="water-head__eyebrow">{eyebrow}</p>}
          {title && <h1 className="water-head__name">{title}</h1>}
        </div>
      )}
      {children}
    </div>,
    slot,
  )
}
