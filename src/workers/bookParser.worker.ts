import JSZip from 'jszip'
import { DOMParser } from 'linkedom'
import type { Chapter, ParsedBook, WordToken } from '@/types/book'

type ParserMessage = { file: File }

self.onmessage = async (event: MessageEvent<ParserMessage>) => {
  try {
    const { file } = event.data
    const extension = file.name.split('.').pop()?.toLowerCase()
    const book = extension === 'epub'
      ? await parseEpub(file)
      : await parseTxt(file)
    self.postMessage({ type: 'result', book })
  } catch (error) {
    self.postMessage({
      type: 'error',
      message: error instanceof Error ? error.message : 'Не удалось прочитать этот файл.',
    })
  }
}

function cleanText(value: string) {
  return value.replace(/\u00a0/g, ' ').replace(/[\t\f\v ]+/g, ' ').trim()
}

function tokenize(paragraphs: string[], chapterTitle: string, startIndex = 0) {
  const words: WordToken[] = []

  paragraphs.forEach((paragraph) => {
    const tokens = cleanText(paragraph).split(/\s+/).filter(Boolean)
    tokens.forEach((text, index) => {
      words.push({
        text,
        endsSentence: /[.!?…][»”"')\]]*$/u.test(text),
        endsParagraph: index === tokens.length - 1,
      })
    })
  })

  return {
    chapter: {
      title: chapterTitle,
      startIndex,
      wordCount: words.length,
    } satisfies Chapter,
    words,
  }
}

function decodeTxt(buffer: ArrayBuffer) {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buffer)
  } catch {
    return new TextDecoder('windows-1251').decode(buffer)
  }
}

async function parseTxt(file: File): Promise<ParsedBook> {
  const source = decodeTxt(await file.arrayBuffer()).replace(/^\uFEFF/, '')
  const lines = source.replace(/\r\n?/g, '\n').split('\n')
  const firstLine = cleanText(lines[0] ?? '')
  const hasTitle = firstLine.startsWith('# ')
  if (hasTitle) lines.shift()

  const paragraphs: string[] = []
  let current: string[] = []

  const flush = () => {
    if (current.length) {
      paragraphs.push(cleanText(current.join(' ').replace(/-\s+/g, '')))
      current = []
    }
  }

  lines.forEach((line) => {
    const cleaned = cleanText(line)
    if (!cleaned) flush()
    else current.push(cleaned)
  })
  flush()

  const title = hasTitle
    ? firstLine.slice(2).trim()
    : file.name.replace(/\.txt$/i, '')
  const { chapter, words } = tokenize(paragraphs, 'Полный текст')

  if (!words.length) throw new Error('В этом TXT-файле не найден текст.')

  return {
    title,
    author: 'Автор не указан',
    format: 'TXT',
    chapters: [chapter],
    words,
  }
}

function xml(source: string) {
  const document = new DOMParser().parseFromString(source, 'text/xml')
  if (document.querySelector('parsererror')) {
    throw new Error('В EPUB обнаружена повреждённая XML-разметка.')
  }
  return document
}

function resolvePath(baseFile: string, reference: string) {
  const base = `https://book.local/${baseFile}`
  const resolved = new URL(reference.split('#')[0], base).pathname.slice(1)
  return decodeURIComponent(resolved)
}

function textFromDocument(document: ReturnType<DOMParser['parseFromString']>) {
  document.querySelectorAll('script, style, svg, nav').forEach((element: { remove: () => void }) => element.remove())
  const body = 'body' in document ? document.body : null
  if (!body) return { title: '', paragraphs: [] as string[] }

  const blocks = Array.from(body.querySelectorAll('h1, h2, h3, p, li, blockquote'))
    .filter((element) => !element.parentElement?.closest('p, li, blockquote'))
  const paragraphs = blocks.length
    ? blocks.map((element) => cleanText(element.textContent ?? '')).filter(Boolean)
    : [cleanText(body.textContent ?? '')].filter(Boolean)
  const heading = body.querySelector('h1, h2, h3')

  return { title: cleanText(heading?.textContent ?? ''), paragraphs }
}

async function parseEpub(file: File): Promise<ParsedBook> {
  const zip = await JSZip.loadAsync(await file.arrayBuffer())
  const containerFile = zip.file('META-INF/container.xml')
  if (!containerFile) throw new Error('Это не похоже на корректный EPUB-файл.')

  const container = xml(await containerFile.async('text'))
  const rootPath = container.getElementsByTagName('rootfile')[0]?.getAttribute('full-path')
  if (!rootPath) throw new Error('В EPUB не указан основной файл книги.')

  const packageFile = zip.file(rootPath)
  if (!packageFile) throw new Error('Основной файл EPUB не найден в архиве.')
  const packageDocument = xml(await packageFile.async('text'))

  const manifest = new Map<string, { href: string; properties: string }>()
  Array.from(packageDocument.getElementsByTagName('item')).forEach((item) => {
    const id = item.getAttribute('id')
    const href = item.getAttribute('href')
    if (id && href) {
      manifest.set(id, {
        href: resolvePath(rootPath, href),
        properties: item.getAttribute('properties') ?? '',
      })
    }
  })

  const spine = Array.from(packageDocument.getElementsByTagName('itemref'))
    .map((item) => item.getAttribute('idref'))
    .filter((id): id is string => Boolean(id))

  const words: WordToken[] = []
  const chapters: Chapter[] = []

  for (const id of spine) {
    const item = manifest.get(id)
    if (!item) continue
    const chapterFile = zip.file(item.href)
    if (!chapterFile) continue

    const document = new DOMParser().parseFromString(
      await chapterFile.async('text'),
      'text/html',
    )
    if (document.querySelector('parsererror')) continue
    const content = textFromDocument(document)
    const parsed = tokenize(
      content.paragraphs,
      content.title || `Раздел ${chapters.length + 1}`,
      words.length,
    )
    if (parsed.words.length) {
      chapters.push(parsed.chapter)
      words.push(...parsed.words)
    }
  }

  if (!words.length) {
    throw new Error('Не удалось извлечь текст. Возможно, книга защищена DRM или содержит только изображения.')
  }

  const coverItem = Array.from(manifest.values()).find((item) =>
    item.properties.split(/\s+/).includes('cover-image'),
  )
  let cover: Blob | undefined
  if (coverItem) {
    const coverFile = zip.file(coverItem.href)
    if (coverFile) cover = await coverFile.async('blob')
  }

  const metadataTitle = packageDocument.getElementsByTagName('dc:title')[0]?.textContent
    ?? packageDocument.getElementsByTagName('title')[0]?.textContent
  const metadataAuthor = packageDocument.getElementsByTagName('dc:creator')[0]?.textContent
    ?? packageDocument.getElementsByTagName('creator')[0]?.textContent

  return {
    title: cleanText(metadataTitle ?? '') || file.name.replace(/\.epub$/i, ''),
    author: cleanText(metadataAuthor ?? '') || 'Автор не указан',
    format: 'EPUB',
    cover,
    chapters,
    words,
  }
}
