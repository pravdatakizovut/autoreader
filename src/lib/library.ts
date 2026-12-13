import { openDB, type DBSchema } from 'idb'
import type { Book, ReadingProgress } from '@/types/book'

interface SlovoDB extends DBSchema {
  books: {
    key: string
    value: Book
  }
  progress: {
    key: string
    value: ReadingProgress
  }
}

const database = openDB<SlovoDB>('slovo-library', 1, {
  upgrade(db) {
    db.createObjectStore('books', { keyPath: 'id' })
    db.createObjectStore('progress', { keyPath: 'bookId' })
  },
})

export async function getBooks() {
  const books = await (await database).getAll('books')
  return books.sort((a, b) => b.addedAt - a.addedAt)
}

export async function getAllProgress() {
  const progress = await (await database).getAll('progress')
  return Object.fromEntries(progress.map((item) => [item.bookId, item]))
}

export async function saveBook(book: Book) {
  await (await database).put('books', book)
}

export async function saveProgress(progress: ReadingProgress) {
  await (await database).put('progress', progress)
}

export async function removeBook(bookId: string) {
  const db = await database
  const transaction = db.transaction(['books', 'progress'], 'readwrite')
  await Promise.all([
    transaction.objectStore('books').delete(bookId),
    transaction.objectStore('progress').delete(bookId),
    transaction.done,
  ])
}
