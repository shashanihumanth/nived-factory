const relative = new Intl.RelativeTimeFormat('en', { numeric: 'auto' })

/** How long ago something happened, as "2h" for a list and "2 hours ago" for a sentence. */
export function ago(ms: number): { short: string, long: string } {
  const minutes = Math.floor(Math.max(0, ms) / 60_000)
  if (minutes === 0) return { short: 'now', long: 'just now' }
  const [value, unit] = minutes < 60 ? [minutes, 'minute'] as const
    : minutes < 1_440 ? [Math.floor(minutes / 60), 'hour'] as const
      : [Math.floor(minutes / 1_440), 'day'] as const
  return { short: `${value}${unit[0]}`, long: relative.format(-value, unit) }
}

const clock = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit' })
const day = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' })

/** The time today, or the day and the time. */
export function moment(at: number, now: number): string {
  const [date, today] = [new Date(at), new Date(now)]
  return date.toDateString() === today.toDateString() ? clock.format(date) : `${day.format(date)}, ${clock.format(date)}`
}

export const ACTIONS = ['recalled', 'saved', 'updated', 'deleted'] as const

/** "2 recalled, 1 saved". Actions that did not happen are left out. */
export function summary(entries: readonly { action: typeof ACTIONS[number] }[]): string {
  return ACTIONS.flatMap((action) => {
    const count = entries.filter(entry => entry.action === action).length
    return count === 0 ? [] : [`${count} ${action}`]
  }).join(', ')
}

/**
 * Turns pictures into links. A memory can repeat text from a web page, and a picture would tell its site that someone reads
 * the memory. shortcut: the invisible character also lands in code such as `vec![1]`, drop this once dsh can switch pictures off.
 */
export const withoutPictures = (markdown: string): string => markdown.replaceAll('![', '!\u2060[')
