import { useEffect, useMemo, useState } from 'react'
import { BookOpen, Clock3, Play, Trash2 } from 'lucide-react'
import type { Book, ReadingProgress } from '@/types/book'

interface BookCardProps {
  book: Book
  progress?: ReadingProgress
  onOpen: () => void
  onDelete: () => void
}

const coverThemes = ['forest', 'rust', 'ink', 'plum']

export function BookCard({ book, progress, onOpen, onDelete }: BookCardProps) {
  const [coverUrl, setCoverUrl] = useState<string>()
  const theme = useMemo(
    () => coverThemes[book.title.length % coverThemes.length],
    [book.title],
  )
  const currentWord = Math.min(progress?.wordIndex ?? 0, Math.max(0, book.words.length - 1))
  const percent = book.words.length > 1 ? Math.round((currentWord / (book.words.length - 1)) * 100) : 0
  const minutesLeft = Math.max(1, Math.ceil((book.words.length - currentWord) / (progress?.wpm ?? 300)))

  useEffect(() => {
    if (!book.cover) return
    const url = URL.createObjectURL(book.cover)
    const timeout = setTimeout(() => setCoverUrl(url), 0)
    return () => {
      clearTimeout(timeout)
      URL.revokeObjectURL(url)
    }
  }, [book.cover])

  return (
    <article className="book-card">
      <button className={`book-cover cover-${theme}`} type="button" onClick={onOpen} aria-label={`Открыть «${book.title}»`}>
        {coverUrl ? <img src={coverUrl} alt="" /> : (
          <>
            <BookOpen className="cover-mark" size={25} strokeWidth={1.5} />
            <span className="cover-title">{book.title}</span>
            <span className="cover-format">{book.format}</span>
          </>
        )}
        <span className="cover-play"><Play size={20} fill="currentColor" /></span>
      </button>
      <div className="book-info">
        <div className="book-heading-row">
          <div>
            <h3>{book.title}</h3>
            <p>{book.author}</p>
          </div>
          <button className="icon-button delete-button" type="button" onClick={onDelete} aria-label={`Удалить «${book.title}»`} title="Удалить книгу">
            <Trash2 size={17} />
          </button>
        </div>
        <div className="book-progress" aria-label={`Прочитано ${percent}%`}>
          <span style={{ transform: `scaleX(${percent / 100})` }} />
        </div>
        <div className="book-meta">
          <span>{percent > 0 ? `${percent}% прочитано` : `${book.words.length.toLocaleString('ru-RU')} слов`}</span>
          <span><Clock3 size={14} /> ~{minutesLeft} мин</span>
        </div>
        <button className="book-open-button" type="button" onClick={onOpen}>
          <Play size={16} fill="currentColor" />
          {percent > 0 ? 'Продолжить' : 'Начать чтение'}
        </button>
      </div>
    </article>
  )
}
