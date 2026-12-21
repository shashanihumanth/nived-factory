/** Replaces dsh's click animation on the new session page with a ring of characters, like a drop falling in water. */

/** Runs in the page, from its source text, so it can use nothing from outside itself. */
function ripple(): void {
  const DURATION = 2200
  const CELL = 12
  /** From the edge of a ring to its crest. */
  const SYMBOLS = '.:-+*#'
  /** The leading ring and the ones that follow it. */
  const RINGS = [1, 0.6, 0.4, 0.25]
  const RING_GAP = 84
  const RING_WIDTH = 24
  const MAX_DROPS = 8
  /** Clicks on these belong to them. The same list as dsh's. */
  const CONTROLS = 'button,a,input,textarea,select,label,[contenteditable],[role=button],[role=dialog],[role=menu],[role=listbox],[data-composer-card]'

  const canvas = document.createElement('canvas')
  canvas.setAttribute('aria-hidden', 'true')
  canvas.dataset.ripple = ''
  const pen = canvas.getContext('2d')
  if (!pen) return
  let drops: { x: number, y: number, start: number }[] = []

  function paint(now: number): void {
    drops = drops.filter(({ start }) => now - start < DURATION)
    // dsh removes its canvas when a conversation opens.
    if (!drops.length || !document.querySelector('[data-home-whale]')) {
      drops = []
      canvas.remove()
      return
    }
    requestAnimationFrame(paint)

    const { clientWidth: width, clientHeight: height } = canvas
    const scale = Math.min(devicePixelRatio, 2)
    // Setting the size also clears the canvas.
    canvas.width = width * scale
    canvas.height = height * scale
    pen!.scale(scale, scale)
    const style = getComputedStyle(canvas)
    pen!.font = `500 12px ${style.fontFamily}`
    pen!.textAlign = 'center'
    pen!.textBaseline = 'middle'
    const crestColor = style.getPropertyValue('--dsw-alias-brand-primary')
    const trailColor = style.getPropertyValue('--dsw-alias-label-caption')

    const waves = drops.map(({ x, y, start }) => {
      const progress = Math.max(0, now - start) / DURATION
      const reach = Math.hypot(Math.max(x, width - x), Math.max(y, height - y))
      return { x, y, reach, radius: reach * (1 - (1 - progress) ** 1.5), fade: Math.min(1, (1 - progress) * 2) }
    })
    for (let y = CELL / 2; y < height; y += CELL) {
      for (let x = CELL / 2; x < width; x += CELL) {
        let crest = 0
        let trail = 0
        for (const wave of waves) {
          // `Math.hypot` is slower, and this runs for every spot on the page.
          const distance = Math.sqrt((x - wave.x) ** 2 + (y - wave.y) ** 2)
          const behind = wave.radius - distance
          const ring = Math.max(0, Math.round(behind / RING_GAP))
          const strength = RINGS[ring]
          const offset = behind - ring * RING_GAP
          // Too far from a ring to show.
          if (!strength || Math.abs(offset) > 1.7 * RING_WIDTH) continue
          const level = strength * wave.fade * (1 - 0.5 * distance / wave.reach) * Math.exp(-((offset / RING_WIDTH) ** 2))
          if (ring) trail += level
          else crest += level
        }
        const level = Math.min(1, crest + trail)
        if (level < 0.06) continue
        // Lifts the faint rings: their lighter symbols already make them quieter.
        pen!.globalAlpha = Math.sqrt(level)
        pen!.fillStyle = crest > trail ? crestColor : trailColor
        pen!.fillText(SYMBOLS[Math.min(SYMBOLS.length - 1, Math.floor(level * SYMBOLS.length))]!, x, y)
      }
    }
  }

  // dsh closes an open menu before the click arrives, so look when the button goes down.
  let closesMenu = false
  addEventListener('pointerdown', () => { closesMenu = !!document.querySelector('[data-menu-material]') }, true)

  document.addEventListener('click', (event) => {
    const page = document.querySelector('[data-home-whale]')?.closest('[data-phase=hero]')
    const target = event.target as Element
    const selection = getSelection()
    if (!page?.contains(target) || target.closest(CONTROLS) || closesMenu || drops.length === MAX_DROPS
      || (selection && !selection.isCollapsed && page.contains(selection.anchorNode))
      || matchMedia('(prefers-reduced-motion:reduce),(forced-colors:active)').matches) return
    if (canvas.parentNode !== page) page.append(canvas)
    const { left, top } = canvas.getBoundingClientRect()
    drops.push({ x: event.clientX - left, y: event.clientY - top, start: performance.now() })
    if (drops.length === 1) requestAnimationFrame(paint)
  })
}

export const script = `(${ripple})()`

export const css = [
  // Hidden, dsh's canvas has no size, so its own animation does not run either.
  'html body [data-home-whale]{display:none}',
  // Above the page's background and below its content, where dsh's was.
  '[data-ripple]{position:absolute;inset:0;z-index:-1;width:100%;height:100%;pointer-events:none;opacity:.6;font-family:var(--ds-font-family-code)}',
].join('')
