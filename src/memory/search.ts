/** Ranks memories against a text with BM25, so that recall needs no embedding model and works offline. */

const K1 = 1.2
const B = 0.75
const STOP_WORDS = new Set('a an and are as at be but by for from has have i in is it its of on or that the this to was we were what when where which with you your'.split(' '))

export const tokens = (text: string) => (text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).filter(word => word.length > 1 && !STOP_WORDS.has(word))

/** The documents that share words with the query, best first, with their scores. */
export function rank<T>(query: string, documents: readonly T[], textOf: (document: T) => string): { document: T, score: number }[] {
  const words = new Set(tokens(query))
  if (words.size === 0 || documents.length === 0) return []
  const bags = documents.map((document) => {
    const counts = new Map<string, number>()
    const list = tokens(textOf(document))
    for (const word of list) counts.set(word, (counts.get(word) ?? 0) + 1)
    return { document, counts, length: list.length }
  })
  const average = bags.reduce((sum, { length }) => sum + length, 0) / bags.length || 1
  const idf = new Map([...words].map((word) => {
    const n = bags.filter(({ counts }) => counts.has(word)).length
    return [word, Math.log(1 + (bags.length - n + 0.5) / (n + 0.5))]
  }))
  return bags.map(({ document, counts, length }) => {
    let score = 0
    for (const word of words) {
      const f = counts.get(word) ?? 0
      if (f > 0) score += idf.get(word)! * f * (K1 + 1) / (f + K1 * (1 - B + B * length / average))
    }
    return { document, score }
  }).filter(({ score }) => score > 0).sort((a, b) => b.score - a.score)
}
