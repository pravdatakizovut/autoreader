import { useRef, useState, type DragEvent } from 'react'
import { ArrowUpFromLine, FileText, LoaderCircle, ShieldCheck, Sparkles } from 'lucide-react'

interface UploadZoneProps {
  importing: boolean
  importName: string
  error: string
  onFiles: (files: FileList | File[]) => void
  onDemo: () => void
}

export function UploadZone({ importing, importName, error, onFiles, onDemo }: UploadZoneProps) {
  const [dragging, setDragging] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  const drop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    setDragging(false)
    if (!importing && event.dataTransfer.files.length) onFiles(event.dataTransfer.files)
  }

  return (
    <div
      className={`upload-zone ${dragging ? 'is-dragging' : ''}`}
      onDragOver={(event) => {
        event.preventDefault()
        setDragging(true)
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={drop}
    >
      <input
        ref={inputRef}
        id="book-upload"
        className="visually-hidden"
        type="file"
        accept=".txt,.epub,text/plain,application/epub+zip"
        multiple
        disabled={importing}
        onChange={(event) => {
          if (event.target.files?.length) onFiles(event.target.files)
          event.target.value = ''
        }}
      />
      <div className="upload-icon" aria-hidden="true">
        {importing ? <LoaderCircle className="spin" size={26} /> : <ArrowUpFromLine size={26} />}
      </div>
      <h2>{importing ? 'Подготавливаем книгу' : 'Добавьте свою книгу'}</h2>
      <p className="upload-description">
        {importing ? importName : 'Перетащите файл сюда или выберите на устройстве'}
      </p>
      <button
        className="button button-primary upload-button"
        type="button"
        disabled={importing}
        onClick={() => inputRef.current?.click()}
      >
        <FileText size={18} />
        {importing ? 'Читаем файл…' : 'Выбрать книгу'}
      </button>
      <div className="format-row" aria-label="Поддерживаемые форматы">
        <span>TXT</span><i /> <span>EPUB</span><i /> <span>до 50 МБ</span>
      </div>
      {error && <div className="upload-error" role="alert">{error}</div>}
      <div className="upload-footer">
        <span><ShieldCheck size={16} /> Только на вашем устройстве</span>
        <button type="button" className="text-button" disabled={importing} onClick={onDemo}>
          <Sparkles size={16} /> Открыть демо
        </button>
      </div>
    </div>
  )
}
