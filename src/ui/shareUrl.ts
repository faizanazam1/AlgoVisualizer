// The browser side of the Share button (ticket 26): the link goes into the address bar and, when the browser allows
// it, onto the clipboard. The link is built by the pure codec (src/app/shareLink.ts).

export type ShareOutcome = 'copied' | 'address-bar'

export async function publishShareLink(hash: string): Promise<ShareOutcome> {
  window.history.replaceState(null, '', hash)
  try {
    await navigator.clipboard.writeText(window.location.href)
    return 'copied'
  } catch {
    // No clipboard (an insecure page, or the browser refused): the link is still in the address bar to copy.
    return 'address-bar'
  }
}

export const SHARE_NOTE: Record<ShareOutcome, string> = {
  copied: 'Link copied',
  'address-bar': 'Link is in the address bar',
}
