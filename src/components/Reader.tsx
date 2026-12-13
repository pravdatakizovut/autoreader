import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import {
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Eye,
  Gauge,
  Minus,
  Moon,
  Pause,
  Play,
  Plus,
  RotateCcw,
  RotateCw,
  Sun,
  Timer,
} from 'lucide-react'
import { saveProgress } from '@/lib/library'
import type { Book, ReaderAccent, ReaderSettings, WordToken } from '@/types/book'

interface ReaderProps {
  book: Book
  initialIndex: number
  settings: ReaderSettings
  onSettings: (settings: ReaderSettings) => void
  onBack: () => void
}

function wordDelay(word: WordToken, wpm: number, smartPauses: boolean) {
  const base = 60_000 / wpm
  if (!smartPauses) return base
  if (word.endsParagraph) return base * 2.4
  if (word.endsSentence) return base * 1.8
  if (/[,;:][»”"')\]]*$/u.test(word.text)) return base * 1.35
  if (word.text.length > 12) return base * 1.25
  return base
}

function splitAtFocusLetter(text: string) {
  const letters = Array.from(text.matchAll(/[\p{L}\p{N}]/gu))
  if (!letters.length) return { prefix: '', focus: text, suffix: '' }
  const focusLetterIndex = Math.min(3, Math.floor((letters.length - 1) * 0.35))
  const characterIndex = letters[focusLetterIndex].index ?? 0
  return {
    prefix: text.slice(0, characterIndex),
    focus: text.slice(characterIndex, characterIndex + 1),
    suffix: text.slice(characterIndex + 1),
  }
}

const accentOptions: Array<{
  id: ReaderAccent
  label: string
  light: string
  dark: string
}> = [
  { id: 'coral', label: 'Коралловый', light: '#c2410c', dark: '#fb923c' },
  { id: 'amber', label: 'Янтарный', light: '#a16207', dark: '#facc15' },
  { id: 'sky', label: 'Небесный', light: '#0369a1', dark: '#38bdf8' },
  { id: 'rose', label: 'Розовый', light: '#be123c', dark: '#fb7185' },
  { id: 'violet', label: 'Фиолетовый', light: '#6d28d9', dark: '#c4b5fd' },
]

export function Reader({ book, initialIndex, settings, onSettings, onBack }: ReaderProps) {
  const [index, setIndex] = useState(() => Math.min(initialIndex, book.words.length - 1))
  const [playing, setPlaying] = useState(false)
  const indexRef = useRef(index)
  const word = book.words[index]
  const isFinished = index === book.words.length - 1
  const percent = book.words.length > 1 ? (index / (book.words.length - 1)) * 100 : 100
  const chapter = useMemo(() => {
    return book.chapters.reduce((current, item) => item.startIndex <= index ? item : current, book.chapters[0])
  }, [book.chapters, index])
  const chapterIndex = book.chapters.indexOf(chapter)
  const focus = splitAtFocusLetter(word.text)

  const goTo = useCallback((next: number) => {
    const bounded = Math.max(0, Math.min(next, book.words.length - 1))
    indexRef.current = bounded
    setIndex(bounded)
  }, [book.words.length])

  const togglePlay = useCallback(() => {
    if (!playing && indexRef.current === book.words.length - 1) goTo(0)
    setPlaying((value) => !value)
  }, [book.words.length, goTo, playing])

  useEffect(() => {
    indexRef.current = index
  }, [index])

  useEffect(() => {
    if (!playing) return
    let stopped = false
    let timer: ReturnType<typeof setTimeout>
    let nextAt = performance.now()

    const schedule = () => {
      const current = indexRef.current
      nextAt += wordDelay(book.words[current], settings.wpm, settings.smartPauses)
      const timeout = Math.max(0, nextAt - performance.now())
      timer = setTimeout(() => {
        if (stopped) return
        if (document.hidden) {
          setPlaying(false)
          return
        }
        const next = Math.min(current + 1, book.words.length - 1)
        indexRef.current = next
        setIndex(next)
        if (next === book.words.length - 1) {
          setPlaying(false)
          return
        }
        schedule()
      }, timeout)
    }

    schedule()
    return () => {
      stopped = true
      clearTimeout(timer)
    }
  }, [book.words, playing, settings.smartPauses, settings.wpm])

  useEffect(() => {
    const pauseWhenHidden = () => {
      if (document.hidden) setPlaying(false)
    }
    document.addEventListener('visibilitychange', pauseWhenHidden)
    return () => document.removeEventListener('visibilitychange', pauseWhenHidden)
  }, [])

  useEffect(() => {
    const timeout = setTimeout(() => {
      void saveProgress({
        bookId: book.id,
        wordIndex: index,
        wpm: settings.wpm,
        updatedAt: Date.now(),
      })
    }, 250)
    return () => clearTimeout(timeout)
  }, [book.id, index, settings.wpm])

  useEffect(() => {
    const keyboard = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement
      if (['INPUT', 'SELECT', 'TEXTAREA', 'BUTTON'].includes(target.tagName)) return
      if (event.code === 'Space') {
        event.preventDefault()
        togglePlay()
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault()
        goTo(indexRef.current - 10)
      } else if (event.key === 'ArrowRight') {
        event.preventDefault()
        goTo(indexRef.current + 10)
      } else if (event.key === 'ArrowUp') {
        event.preventDefault()
        onSettings({ ...settings, wpm: Math.min(600, settings.wpm + 10) })
      } else if (event.key === 'ArrowDown') {
        event.preventDefault()
        onSettings({ ...settings, wpm: Math.max(100, settings.wpm - 10) })
      } else if (event.key === 'Escape') {
        onBack()
      }
    }
    window.addEventListener('keydown', keyboard)
    return () => window.removeEventListener('keydown', keyboard)
  }, [goTo, onBack, onSettings, settings, togglePlay])

  const setWpm = (wpm: number) => onSettings({ ...settings, wpm: Math.max(100, Math.min(600, wpm)) })
  const wordStyle = {
    '--reader-font-size': `${settings.fontScale / Math.max(1, word.text.length / 20)}rem`,
  } as CSSProperties
  const activeAccent = accentOptions.find((option) => option.id === settings.accent) ?? accentOptions[0]
  const readerStyle = {
    '--word-accent': activeAccent[settings.theme],
  } as CSSProperties

  return (
    <main className="reader-shell" data-theme={settings.theme} style={readerStyle}>
      <header className="reader-header">
        <button className="reader-back" type="button" onClick={onBack} aria-label="Библиотека">
          <ArrowLeft size={19} /> <span>Библиотека</span>
        </button>
        <div className="reader-book-title">
          <strong>{book.title}</strong>
          <span>{book.author}</span>
        </div>
        <div className="reader-header-actions">
          <div className="reader-local"><Check size={16} /> <span>Позиция сохранена</span></div>
          <button
            className="theme-toggle"
            type="button"
            onClick={() => onSettings({ ...settings, theme: settings.theme === 'dark' ? 'light' : 'dark' })}
            aria-label={settings.theme === 'dark' ? 'Включить светлую тему' : 'Включить тёмную тему'}
            title={settings.theme === 'dark' ? 'Светлая тема' : 'Тёмная тема'}
          >
            {settings.theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
            <span>{settings.theme === 'dark' ? 'Светлая' : 'Тёмная'}</span>
          </button>
        </div>
      </header>

      <section className="reader-content" aria-label="Экран чтения">
        <div className="reader-chapter-row">
          <span>Глава {chapterIndex + 1} из {book.chapters.length}</span>
          <div className="chapter-select">
            <select
              aria-label="Выбрать главу"
              value={chapterIndex}
              onChange={(event) => {
                setPlaying(false)
                goTo(book.chapters[Number(event.target.value)].startIndex)
              }}
            >
              {book.chapters.map((item, itemIndex) => (
                <option key={`${item.startIndex}-${item.title}`} value={itemIndex}>{item.title}</option>
              ))}
            </select>
            <ChevronDown size={16} aria-hidden="true" />
          </div>
        </div>

        <div className="word-stage">
          <div className="focus-line" aria-hidden="true" />
          <div
            className={`reader-word ${settings.focusLetter ? 'orp-word' : 'plain-word'}`}
            style={wordStyle}
            aria-label={`Текущее слово: ${word.text}`}
          >
            {settings.focusLetter ? (
              <>
                <span className="word-prefix">{focus.prefix}</span>
                <span className="word-focus">{focus.focus}</span>
                <span className="word-suffix">{focus.suffix}</span>
              </>
            ) : <span>{word.text}</span>}
          </div>
          {isFinished && <div className="finished-label"><Check size={16} /> Книга прочитана</div>}
        </div>

        <div className="reader-controls">
          <div className="playback-row">
            <button className="reader-icon-button seek-button" type="button" onClick={() => goTo(indexRef.current - 10)} disabled={index === 0} aria-label="Назад на 10 слов" title="Назад на 10 слов">
              <RotateCcw size={18} />
              <span>10</span>
            </button>
            <button className="reader-icon-button chapter-skip" type="button" onClick={() => goTo(chapterIndex > 0 ? book.chapters[chapterIndex - 1].startIndex : 0)} disabled={index === 0} aria-label="Предыдущая глава" title="Предыдущая глава">
              <ChevronLeft size={24} />
            </button>
            <button className="play-button" type="button" onClick={togglePlay} aria-label={playing ? 'Пауза' : isFinished ? 'Читать заново' : 'Продолжить чтение'}>
              {playing ? <Pause size={29} fill="currentColor" /> : <Play size={29} fill="currentColor" />}
            </button>
            <button className="reader-icon-button chapter-skip" type="button" onClick={() => goTo(chapterIndex < book.chapters.length - 1 ? book.chapters[chapterIndex + 1].startIndex : book.words.length - 1)} disabled={isFinished} aria-label="Следующая глава" title="Следующая глава">
              <ChevronRight size={24} />
            </button>
            <button className="reader-icon-button seek-button" type="button" onClick={() => goTo(indexRef.current + 10)} disabled={isFinished} aria-label="Вперёд на 10 слов" title="Вперёд на 10 слов">
              <RotateCw size={18} />
              <span>10</span>
            </button>
          </div>

          <div className="progress-block">
            <input
              aria-label="Позиция в книге"
              type="range"
              min="0"
              max={book.words.length - 1}
              value={index}
              style={{ '--range-progress': `${percent}%` } as CSSProperties}
              onChange={(event) => {
                setPlaying(false)
                goTo(Number(event.target.value))
              }}
            />
            <div className="progress-labels">
              <span>{(index + 1).toLocaleString('ru-RU')} / {book.words.length.toLocaleString('ru-RU')} слов</span>
              <span>{Math.round(percent)}%</span>
            </div>
          </div>

          <div className="reader-settings-row">
            <div className="speed-control">
              <Gauge size={19} />
              <button type="button" onClick={() => setWpm(settings.wpm - 10)} disabled={settings.wpm <= 100} aria-label="Уменьшить скорость"><Minus size={17} /></button>
              <label>
                <input aria-label="Скорость чтения" type="range" min="100" max="600" step="10" value={settings.wpm} onChange={(event) => setWpm(Number(event.target.value))} />
                <span><strong>{settings.wpm}</strong> слов/мин</span>
              </label>
              <button type="button" onClick={() => setWpm(settings.wpm + 10)} disabled={settings.wpm >= 600} aria-label="Увеличить скорость"><Plus size={17} /></button>
            </div>
            <div className="reader-toggles">
              <button className={settings.smartPauses ? 'is-active' : ''} type="button" onClick={() => onSettings({ ...settings, smartPauses: !settings.smartPauses })} aria-pressed={settings.smartPauses} title="Делать паузы после знаков препинания">
                <Timer size={18} /> <span>Умные паузы</span>
              </button>
              <button className={settings.focusLetter ? 'is-active' : ''} type="button" onClick={() => onSettings({ ...settings, focusLetter: !settings.focusLetter })} aria-pressed={settings.focusLetter} title="Фиксировать опорную букву в центре">
                <Eye size={18} /> <span>Опорная буква</span>
              </button>
              <div className="font-control" aria-label="Размер шрифта">
                <button type="button" onClick={() => onSettings({ ...settings, fontScale: Math.max(3, settings.fontScale - 0.25) })} disabled={settings.fontScale <= 3} aria-label="Уменьшить шрифт">A−</button>
                <button type="button" onClick={() => onSettings({ ...settings, fontScale: Math.min(6, settings.fontScale + 0.25) })} disabled={settings.fontScale >= 6} aria-label="Увеличить шрифт">A+</button>
              </div>
            </div>
          </div>
          <div className="accent-picker" role="group" aria-label="Цвет опорной буквы">
            <span>Цвет буквы</span>
            <div className="accent-options">
              {accentOptions.map((option) => (
                <button
                  key={option.id}
                  className={settings.accent === option.id ? 'is-selected' : ''}
                  style={{ '--swatch-color': option[settings.theme] } as CSSProperties}
                  type="button"
                  onClick={() => onSettings({ ...settings, accent: option.id })}
                  aria-label={`Цвет опорной буквы: ${option.label}`}
                  aria-pressed={settings.accent === option.id}
                  title={option.label}
                >
                  {settings.accent === option.id && <Check size={14} strokeWidth={3} />}
                </button>
              ))}
            </div>
          </div>
          <p className="keyboard-hint"><kbd>Пробел</kbd> пауза <i /> <kbd>←</kbd><kbd>→</kbd> навигация <i /> <kbd>↑</kbd><kbd>↓</kbd> темп</p>
        </div>
      </section>
    </main>
  )
}
