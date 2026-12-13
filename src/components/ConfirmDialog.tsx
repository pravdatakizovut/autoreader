import { useEffect, useRef } from 'react'
import { Trash2, X } from 'lucide-react'

interface ConfirmDialogProps {
  title: string
  bookTitle: string
  onCancel: () => void
  onConfirm: () => void
}

export function ConfirmDialog({ title, bookTitle, onCancel, onConfirm }: ConfirmDialogProps) {
  const ref = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const dialog = ref.current
    dialog?.showModal()
    return () => dialog?.close()
  }, [])

  return (
    <dialog
      ref={ref}
      className="confirm-dialog"
      aria-labelledby="confirm-title"
      onCancel={(event) => {
        event.preventDefault()
        onCancel()
      }}
      onClick={(event) => {
        if (event.target === ref.current) onCancel()
      }}
    >
      <div className="dialog-content">
        <button className="icon-button dialog-close" type="button" onClick={onCancel} aria-label="Закрыть">
          <X size={20} />
        </button>
        <div className="dialog-icon"><Trash2 size={23} /></div>
        <h2 id="confirm-title">{title}</h2>
        <p>«{bookTitle}» и сохранённый прогресс будут удалены с этого устройства.</p>
        <div className="dialog-actions">
          <button className="button button-secondary" type="button" onClick={onCancel}>Отмена</button>
          <button className="button button-danger" type="button" onClick={onConfirm}>Удалить</button>
        </div>
      </div>
    </dialog>
  )
}
