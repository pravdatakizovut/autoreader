import type { ParsedBook } from '@/types/book'

export function parseBook(file: File): Promise<ParsedBook> {
  return new Promise((resolve, reject) => {
    if (file.size > 50 * 1024 * 1024) {
      reject(new Error('Файл больше 50 МБ. Попробуйте книгу меньшего размера.'))
      return
    }

    const extension = file.name.split('.').pop()?.toLowerCase()
    if (extension !== 'txt' && extension !== 'epub') {
      reject(new Error('Пока поддерживаются только файлы TXT и EPUB.'))
      return
    }

    const worker = new Worker(new URL('../workers/bookParser.worker.ts', import.meta.url), {
      type: 'module',
    })

    worker.onmessage = (event: MessageEvent) => {
      if (event.data.type === 'result') {
        resolve(event.data.book)
        worker.terminate()
      }
      if (event.data.type === 'error') {
        reject(new Error(event.data.message))
        worker.terminate()
      }
    }

    worker.onerror = () => {
      reject(new Error('Не удалось обработать книгу. Проверьте, что файл не повреждён.'))
      worker.terminate()
    }

    worker.postMessage({ file })
  })
}
