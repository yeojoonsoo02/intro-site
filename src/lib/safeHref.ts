// Firestore·RSS처럼 코드 밖에서 온 주소를 href에 넣기 전에 거른다.
// React 18은 javascript: 주소를 경고만 하고 그대로 렌더하므로, http(s)·mailto만 남긴다.
const ALLOWED = new Set(['http:', 'https:', 'mailto:'])

export function safeHref(url: string | null | undefined): string | undefined {
  if (!url) return undefined
  try {
    const parsed = new URL(url.trim())
    return ALLOWED.has(parsed.protocol) ? parsed.toString() : undefined
  } catch {
    return undefined
  }
}
