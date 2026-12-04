// The platform's scrollbar width in CSS pixels (ticket 57, D78). A classic scrollbar (Windows, Linux) takes room inside a box,
// so a Card body that scrolls vertically loses that much width, and one that scrolls horizontally loses that much height.
// Overlay scrollbars (macOS, phones, headless Chromium) take no room, so this is 0 there and nothing changes. Measured once,
// on first use, with a hidden probe that scrolls, and cached.
let cached: number | null = null

export function scrollbarSize(): number {
  if (cached !== null) return cached
  if (typeof document === 'undefined') return 0
  const probe = document.createElement('div')
  probe.style.cssText = 'position:absolute;top:-9999px;left:-9999px;width:100px;height:100px;overflow:scroll;visibility:hidden'
  document.body.appendChild(probe)
  cached = probe.offsetWidth - probe.clientWidth
  probe.remove()
  return cached
}
