/** The character that stands for an agent: a round body whose eyes and movement show what the agent does. */
import * as React from 'react'
import type { AgentView } from '../run.ts'

const COLORS = ['#4f83cc', '#d19a2a', '#2f9c95', '#cf6a9c', '#5c9e57', '#8b6fc9', '#3fa4c9', '#a8795a', '#8f9638', '#5e6ad2', '#a1529a', '#6f8296']
const LEAD = '#c56141'
const MOVES = ['hop', 'sway', 'nod', 'lean']
const LOOKS = ['a', 'b', 'c']

type Look = Pick<AgentView, 'index' | 'color' | 'status'>

export function Face({ agent: { index, color, status }, size }: { agent: Look, size: number }) {
  const style = {
    fontSize: size,
    '--c': index < 0 ? LEAD : COLORS[color],
    // Different speeds, so that a group never moves in step.
    '--beat': `${(0.75 + (index + 5) % 5 * 0.17).toFixed(2)}s`,
    '--blink': `${3.1 + (index + 7) % 7 * 0.5}s`,
  } as React.CSSProperties
  return (
    <span className="face" data-status={status} data-move={MOVES[(index + 4) % 4]} data-look={LOOKS[(index + 3) % 3]} style={style} aria-hidden="true">
      <span className="body"><span className="eyes"><i /><i /></span></span>
    </span>
  )
}
