import { useEffect, useRef, useState } from 'react'
import { setConfirmHandler, type ConfirmRequest } from '../lib/confirm'

/** Shows `confirmAction()` requests as the app's own modal dialog. Mounted once, in App. */
export function ConfirmHost() {
  const [request, setRequest] = useState<ConfirmRequest>()
  const current = useRef<ConfirmRequest>(undefined)
  const dialog = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    setConfirmHandler((next) => {
      // A new request replaces one still open, which counts as cancelled.
      current.current?.resolve(false)
      current.current = next
      setRequest(next)
    })
    return () => setConfirmHandler(undefined)
  }, [])

  useEffect(() => {
    const el = dialog.current
    if (request && el && !el.open) el.showModal()
  }, [request])

  function close(ok: boolean) {
    current.current?.resolve(ok)
    current.current = undefined
    setRequest(undefined)
    dialog.current?.close()
  }

  return (
    <dialog
      ref={dialog}
      className="confirm"
      aria-labelledby="confirm-message"
      onCancel={(e) => {
        e.preventDefault()
        close(false)
      }}
      onClick={(e) => e.target === dialog.current && close(false)}
    >
      {request && (
        <div className="confirm__body">
          <p id="confirm-message" className="confirm__message">
            {request.message}
          </p>
          <div className="button-row confirm__actions">
            <button className="button" onClick={() => close(false)} autoFocus>
              Cancel
            </button>
            <button
              className={`button ${request.danger ? 'button--danger' : 'button--primary'}`}
              onClick={() => close(true)}
            >
              {request.confirmLabel}
            </button>
          </div>
        </div>
      )}
    </dialog>
  )
}
