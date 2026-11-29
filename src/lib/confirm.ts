// In-app confirmation, in place of the browser's own `window.confirm` pop-up.
// `confirmAction()` can be awaited from any handler; <ConfirmHost /> (mounted once in App) shows it.

export interface ConfirmOptions {
  /** The confirm button's label. */
  confirmLabel?: string
  /** Shows the confirm button in red (removals and deletions). */
  danger?: boolean
}

export interface ConfirmRequest extends Required<ConfirmOptions> {
  message: string
  resolve: (ok: boolean) => void
}

let show: ((request: ConfirmRequest) => void) | undefined

/** Called by the host when it mounts (with its handler) and unmounts (with undefined). */
export function setConfirmHandler(handler: ((request: ConfirmRequest) => void) | undefined): void {
  show = handler
}

/** Resolves true on confirm, false on Cancel, Escape or a tap outside. */
export function confirmAction(message: string, options: ConfirmOptions = {}): Promise<boolean> {
  return new Promise((resolve) => {
    const request = { message, confirmLabel: options.confirmLabel ?? 'OK', danger: options.danger ?? false, resolve }
    // Without the host (e.g. in a test), fall back to the browser's dialog.
    if (show) show(request)
    else resolve(window.confirm(message))
  })
}
