import { useCallback, useEffect, useRef, useState } from 'react'
import { BookOpenText, LibraryBig, Plus, ShieldCheck, WifiOff, Zap } from 'lucide-react'
import { BookCard } from '@/components/BookCard'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { Reader } from '@/components/Reader'
import { UploadZone } from '@/components/UploadZone'
import { getAllProgress, getBooks, removeBook, saveBook } from '@/lib/library'
import { parseBook } from '@/lib/parseBook'
import type { Book, ReaderSettings, ReadingProgress } from '@/types/book'
import './App.css'

const defaultSettings: ReaderSettings = {
  wpm: 300,
  smartPauses: true,
  focusLetter: true,
  fontScale: 4.5,
  theme: 'dark',
  accent: 'coral',
}

function loadSettings(): ReaderSettings {
  try {
    const saved = localStorage.getItem('slovo-settings')
    return saved ? { ...defaultSettings, ...JSON.parse(saved) } : defaultSettings
  } catch {
    return defaultSettings
  }
}

export default function App() {
  const [books, setBooks] = useState<Book[]>([])
  const [progress, setProgress] = useState<Record<string, ReadingProgress>>({})
  const [loading, setLoading] = useState(true)
  const [selected, setSelected] = useState<{ book: Book; initialIndex: number } | null>(null)
  const [deleting, setDeleting] = useState<Book | null>(null)
  const [importing, setImporting] = useState(false)
  const [importName, setImportName] = useState('')
  const [error, setError] = useState('')
  const [settings, setSettings] = useState<ReaderSettings>(loadSettings)
  const importRef = useRef(false)

  const refreshLibrary = useCallback(async () => {
    const [storedBooks, storedProgress] = await Promise.all([getBooks(), getAllProgress()])
    setBooks(storedBooks)
    setProgress(storedProgress)
    setLoading(false)
  }, [])

  useEffect(() => {
    void refreshLibrary()
  }, [refreshLibrary])

  useEffect(() => {
    localStorage.setItem('slovo-settings', JSON.stringify(settings))
  }, [settings])

  useEffect(() => {
    document.title = selected ? `${selected.book.title} — Слово` : 'Слово — читайте в своём темпе'
  }, [selected])

  const importFiles = useCallback(async (files: FileList | File[]) => {
    if (importRef.current) return
    importRef.current = true
    setImporting(true)
    setError('')

    try {
      for (const file of Array.from(files)) {
        setImportName(file.name)
        const parsed = await parseBook(file)
        const book: Book = {
          ...parsed,
          id: crypto.randomUUID(),
          addedAt: Date.now(),
        }
        await saveBook(book)
      }
      await refreshLibrary()
    } catch (importError) {
      setError(importError instanceof Error ? importError.message : 'Не удалось добавить книгу.')
    } finally {
      importRef.current = false
      setImporting(false)
      setImportName('')
    }
  }, [refreshLibrary])

  const openDemo = useCallback(async () => {
    if (importRef.current) return
    try {
      setError('')
      const response = await fetch(`${import.meta.env.BASE_URL}demo.txt`)
      if (!response.ok) throw new Error('Демонстрационный текст не загрузился.')
      const file = new File([await response.blob()], 'Первое чтение.txt', { type: 'text/plain' })
      await importFiles([file])
    } catch (demoError) {
      setError(demoError instanceof Error ? demoError.message : 'Не удалось открыть демо.')
    }
  }, [importFiles])

  const confirmDelete = async () => {
    if (!deleting) return
    await removeBook(deleting.id)
    setDeleting(null)
    await refreshLibrary()
  }

  if (selected) {
    return (
      <Reader
        book={selected.book}
        initialIndex={selected.initialIndex}
        settings={settings}
        onSettings={setSettings}
        onBack={() => {
          setSelected(null)
          void refreshLibrary()
        }}
      />
    )
  }

  const totalWords = books.reduce((sum, book) => sum + book.words.length, 0)

  return (
    <div className="app-shell">
      <header className="app-header">
        <button className="brand" type="button" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })} aria-label="Слово — наверх">
          <span className="brand-mark"><BookOpenText size={23} /></span>
          <span>слово</span>
        </button>
        <div className="header-actions">
          <span className="local-note"><ShieldCheck size={17} /> Локальная библиотека</span>
          <button className="button button-header" type="button" disabled={importing} onClick={() => document.getElementById('book-upload')?.click()}>
            <Plus size={18} /> Добавить книгу
          </button>
        </div>
      </header>

      <main>
        <section className="hero-section">
          <div className="hero-copy">
            <div className="hero-kicker"><span /> Новый ритм чтения</div>
            <h1>Вся книга.<br />Одно <em>слово.</em></h1>
            <p>Читайте без движения глаз по странице. Выберите темп, смотрите в центр и погружайтесь в историю.</p>
            <div className="hero-benefits">
              <span><Zap size={17} /> До 600 слов/мин</span>
              <span><WifiOff size={17} /> Работает офлайн</span>
            </div>
          </div>
          <UploadZone importing={importing} importName={importName} error={error} onFiles={importFiles} onDemo={openDemo} />
        </section>

        <section className="library-section" id="library">
          <div className="section-heading">
            <div>
              <h2><LibraryBig size={26} /> Ваша библиотека</h2>
              <p>{books.length ? 'Продолжите с того места, где остановились.' : 'Здесь появятся добавленные вами книги.'}</p>
            </div>
            {books.length > 0 && (
              <div className="library-stats">
                <span><strong>{books.length}</strong> {books.length === 1 ? 'книга' : books.length < 5 ? 'книги' : 'книг'}</span>
                <i />
                <span><strong>{totalWords.toLocaleString('ru-RU')}</strong> слов</span>
              </div>
            )}
          </div>

          {loading ? (
            <div className="library-loading" aria-label="Загружаем библиотеку"><span /><span /><span /></div>
          ) : books.length ? (
            <div className="book-grid">
              {books.map((book) => (
                <BookCard
                  key={book.id}
                  book={book}
                  progress={progress[book.id]}
                  onOpen={() => setSelected({ book, initialIndex: progress[book.id]?.wordIndex ?? 0 })}
                  onDelete={() => setDeleting(book)}
                />
              ))}
            </div>
          ) : (
            <div className="empty-library">
              <div className="empty-book-stack" aria-hidden="true"><span /><span /><BookOpenText size={29} /></div>
              <div>
                <h3>Начните с первой страницы</h3>
                <p>Добавьте TXT или EPUB — или откройте наше короткое демо, чтобы попробовать формат прямо сейчас.</p>
              </div>
              <button className="button button-secondary" type="button" disabled={importing} onClick={openDemo}>Открыть демо</button>
            </div>
          )}
        </section>
      </main>

      <footer className="app-footer">
        <span className="footer-brand">слово</span>
        <p>Книги остаются на вашем устройстве. Без аккаунтов и облачной загрузки.</p>
        <span>Читайте в своём темпе.</span>
      </footer>

      {deleting && (
        <ConfirmDialog
          title="Удалить книгу?"
          bookTitle={deleting.title}
          onCancel={() => setDeleting(null)}
          onConfirm={() => void confirmDelete()}
        />
      )}
    </div>
  )
}
