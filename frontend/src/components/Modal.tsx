import { useEffect, useRef, type FormEvent, type ReactNode } from 'react'
import { X } from 'lucide-react'

interface ModalProps {
  open: boolean
  title: string
  description?: ReactNode
  onClose: () => void
  onSubmit?: (e: FormEvent) => void
  children?: ReactNode
  footer: ReactNode
  size?: 'sm' | 'md'
}

/**
 * Built on the native <dialog> element: focus trapping, Escape-to-close and
 * inert background come from the browser, which keeps this accessible with little code.
 */
export function Modal({ open, title, description, onClose, onSubmit, children, footer, size = 'md' }: ModalProps) {
  const ref = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) dialog.showModal()
    if (!open && dialog.open) dialog.close()
  }, [open])

  return (
    <dialog
      ref={ref}
      className={`modal${size === 'sm' ? ' modal-sm' : ''}`}
      aria-labelledby="modal-title"
      onCancel={(e) => { e.preventDefault(); onClose() }}
      onMouseDown={(e) => { if (e.target === ref.current) onClose() }}
    >
      {open && (
        <form
          className="modal-form"
          noValidate
          onSubmit={(e) => { e.preventDefault(); onSubmit?.(e) }}
        >
          <div className="modal-head">
            <div>
              <h2 className="modal-title" id="modal-title">{title}</h2>
              {description && <p className="modal-desc">{description}</p>}
            </div>
            <button type="button" className="btn btn-ghost btn-icon btn-sm" onClick={onClose} aria-label="Close">
              <X size={16} />
            </button>
          </div>
          {children && <div className="modal-body">{children}</div>}
          <div className="modal-foot">{footer}</div>
        </form>
      )}
    </dialog>
  )
}

export function ConfirmDialog({ open, title, message, confirmLabel, busy, onConfirm, onClose }: {
  open: boolean
  title: string
  message: ReactNode
  confirmLabel: string
  busy?: boolean
  onConfirm: () => void
  onClose: () => void
}) {
  return (
    <Modal
      open={open}
      size="sm"
      title={title}
      description={message}
      onClose={onClose}
      onSubmit={onConfirm}
      footer={
        <>
          <button type="button" className="btn" onClick={onClose} disabled={busy}>Cancel</button>
          <button type="submit" className="btn btn-danger" disabled={busy} autoFocus>
            {busy && <span className="spinner" aria-hidden />} {confirmLabel}
          </button>
        </>
      }
    />
  )
}
