import { useEffect, useRef, type ReactNode } from 'react'

/**
 * Right-side panel built on the native <dialog> element (shown with showModal), so the browser
 * provides the focus trap, Escape handling, inert background and focus return to the opener.
 * Clicking the backdrop closes it. Content only mounts while open.
 */
export function Drawer({ open, onClose, labelledBy, className, children }: {
  open: boolean
  onClose: () => void
  labelledBy: string
  className?: string
  children: ReactNode
}) {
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
      className={`drawer${className ? ` ${className}` : ''}`}
      aria-labelledby={labelledBy}
      onCancel={(e) => { e.preventDefault(); onClose() }}
      onMouseDown={(e) => { if (e.target === ref.current) onClose() }}
    >
      {open && children}
    </dialog>
  )
}
