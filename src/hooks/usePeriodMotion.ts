import { useLayoutEffect, useRef, type RefObject } from 'react'
import type { CalendarView } from '../lib/calendar'
import type { IsoDate } from '../lib/dates'

/**
 * Animates the calendar's content when the period on show changes: it slides in from the right
 * for a later period, from the left for an earlier one, and fades up for another view. The
 * header above stays where it is. Nothing moves for people who ask for reduced motion.
 */
export function usePeriodMotion(ref: RefObject<HTMLElement | null>, view: CalendarView, start: IsoDate) {
  const previous = useRef<{ view: CalendarView; start: IsoDate } | undefined>(undefined)

  useLayoutEffect(() => {
    const before = previous.current
    previous.current = { view, start }
    const el = ref.current
    if (!before || !el || (before.view === view && before.start === start)) return
    if (typeof el.animate !== 'function' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

    const from =
      before.view !== view
        ? { opacity: 0, transform: 'translateY(8px)' }
        : { opacity: 0, transform: `translateX(${start > before.start ? 32 : -32}px)` }
    el.animate([from, { opacity: 1, transform: 'none' }], { duration: 240, easing: 'cubic-bezier(0.2, 0.7, 0.2, 1)' })
  }, [ref, view, start])
}
