import * as React from 'react'

const PATHS = {
  tick: 'm3 8.5 3.2 3L13 4.8',
  cross: 'm4 4 8 8M12 4l-8 8',
  ring: 'M8 4a4 4 0 1 1 0 8 4 4 0 0 1 0-8',
  warning: 'M8 2 15 14H1ZM8 6.5v3.2M8 11.8v.1',
  branch: 'M4 5.3v5.4M12 7.3c0 2.6-5 1.8-7.4 3.6M4 1.7a1.8 1.8 0 1 1 0 3.6 1.8 1.8 0 0 1 0-3.6M4 10.7a1.8 1.8 0 1 1 0 3.6 1.8 1.8 0 0 1 0-3.6M12 3.7a1.8 1.8 0 1 1 0 3.6 1.8 1.8 0 0 1 0-3.6',
  merge: 'M4 5.3v5.4M4.6 5.2C5.5 8 8 9 10.2 9M4 1.7a1.8 1.8 0 1 1 0 3.6 1.8 1.8 0 0 1 0-3.6M4 10.7a1.8 1.8 0 1 1 0 3.6 1.8 1.8 0 0 1 0-3.6M12 7.2a1.8 1.8 0 1 1 0 3.6 1.8 1.8 0 0 1 0-3.6',
  review: 'M1.5 8S4 3.5 8 3.5 14.5 8 14.5 8 12 12.5 8 12.5 1.5 8 1.5 8M8 6.2a1.8 1.8 0 1 1 0 3.6 1.8 1.8 0 0 1 0-3.6',
  retry: 'M13 8a5 5 0 1 1-1.6-3.7M13 2.5v2.8h-2.8',
  chevron: 'm6 3.5 4.5 4.5L6 12.5',
  start: 'M5 3.5 12 8l-7 4.5Z',
} as const

export function Icon({ name }: { name: keyof typeof PATHS | 'dot' }) {
  return (
    <svg className="icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {name === 'dot' ? <circle cx="8" cy="8" r="4" fill="currentColor" stroke="none" /> : <path d={PATHS[name]} />}
    </svg>
  )
}
