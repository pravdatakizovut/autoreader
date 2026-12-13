export interface WordToken {
  text: string
  endsSentence: boolean
  endsParagraph: boolean
}

export interface Chapter {
  title: string
  startIndex: number
  wordCount: number
}

export interface Book {
  id: string
  title: string
  author: string
  format: 'TXT' | 'EPUB'
  addedAt: number
  cover?: Blob
  chapters: Chapter[]
  words: WordToken[]
}

export interface ReadingProgress {
  bookId: string
  wordIndex: number
  wpm: number
  updatedAt: number
}

export interface ReaderSettings {
  wpm: number
  smartPauses: boolean
  focusLetter: boolean
  fontScale: number
}

export interface ParsedBook {
  title: string
  author: string
  format: 'TXT' | 'EPUB'
  cover?: Blob
  chapters: Chapter[]
  words: WordToken[]
}
