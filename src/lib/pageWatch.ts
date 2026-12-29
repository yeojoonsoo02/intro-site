// 한 화면을 지켜보며 본 시간·스크롤·누른 것·화면 오류를 기록한다(lib/track.ts 로 남긴다).
// React 가 필요 없다 — 이 사이트는 features/analytics/SiteTracker.tsx 가, 다른 사이트는 embed/tracker.ts 가 쓴다.
import { currentPage, flush, startPage, track, trackFor } from './track'

const MAX_ERRORS_PER_PAGE = 3
// 화면에 머무는 동안 중간값을 남기는 시점(초). 떠나는 순간의 전송은 브라우저가 버릴 수 있어서(다른 주소로 넘어갈 때 등)
// 그것만 믿으면 머문 시간이 통째로 빠진다. 통계는 같은 화면의 가장 큰 값을 쓴다.
const CHECKPOINTS_SEC = [2, 5, 10, 20, 30, 60, 120, 180, 300, 600]
// 스크롤이 멈추고 이만큼 지나면 내려간 깊이를 남긴다(끝까지 내리고 바로 나가는 방문).
const SCROLL_SETTLE_MS = 1200
// 누를 때마다 본 시간을 같이 남기되, 연달아 누르면 한 번만.
const CLICK_REPORT_GAP_MS = 1000

/** 지금까지 화면 아래쪽이 문서의 몇 %까지 내려갔는지. 스크롤이 없는 짧은 화면은 100. */
function seenDepth(): number {
  const doc = document.documentElement
  const total = doc.scrollHeight
  if (total <= 0) return 0
  return Math.min(100, Math.round(((window.scrollY + window.innerHeight) / total) * 100))
}

/** 누른 것이 화면의 어느 자리에 있는지. data-zone 으로 직접 적어 둔 값이 먼저다. */
export function zoneOf(el: Element): string {
  const marked = el.closest<HTMLElement>('[data-zone]')
  if (marked?.dataset.zone) return marked.dataset.zone
  if (el.closest('[role="dialog"], dialog')) return 'dialog'
  if (el.closest('footer')) return 'footer'
  if (el.closest('nav')) return 'nav'
  if (el.closest('header')) return 'header'
  return 'page'
}

/** 링크 주소에서 남길 부분만. 바깥 사이트는 호스트+경로, 메일·전화는 종류만(주소·번호는 남기지 않는다). */
function hrefOf(a: HTMLAnchorElement): { href: string; ext: boolean } {
  const raw = a.getAttribute('href') ?? ''
  if (/^(mailto|tel|sms):/i.test(raw)) return { href: raw.split(':')[0].toLowerCase(), ext: true }
  try {
    const url = new URL(a.href, location.href)
    if (url.host === location.host) return { href: url.pathname + url.hash, ext: false }
    return { href: (url.host + url.pathname).slice(0, 120), ext: true }
  } catch {
    return { href: '', ext: false }
  }
}

interface PageState {
  path: string
  pv: number
  /** 지금까지 보인 시간(ms). 보이는 중이면 since 부터 지금까지를 더해야 한다. */
  visibleMs: number
  since: number
  depth: number
  errors: number
  /** 마지막으로 남긴 값 — 같은 값을 두 번 남기지 않는다(탭 가림과 페이지 닫힘이 연달아 온다). */
  sentMs: number
  sentDepth: number
}

function pause(state: PageState): void {
  if (state.since === 0) return
  state.visibleMs += Date.now() - state.since
  state.since = 0
}

/**
 * 지금까지 본 시간·깊이를 남긴다('화면 떠남' 기록이지만 머무는 중간에도 남긴다). 여러 번 불려도 된다.
 * minGapMs 를 주면 깊이가 그대로이고 지난번에 남긴 뒤 그만큼 지나지 않았을 때는 건너뛴다.
 */
function report(state: PageState, minGapMs = 0): void {
  if (!state.path) return
  const ms = state.visibleMs + (state.since > 0 ? Date.now() - state.since : 0)
  if (ms === state.sentMs && state.depth === state.sentDepth) return
  if (state.depth === state.sentDepth && ms - state.sentMs < minGapMs) return
  state.sentMs = ms
  state.sentDepth = state.depth
  trackFor({ path: state.path, pv: state.pv }, 'page_leave', { ms, scroll: state.depth })
}

export interface PageWatcher {
  /** 새 화면을 보기 시작했다 — 앞 화면의 머문 시간을 남기고 새 화면을 잰다. */
  navigate(path: string): void
  /** 지켜보기를 끝낸다(마지막 값을 남기고 듣던 것을 모두 뗀다). */
  stop(): void
}

export interface WatchOptions {
  /** 누른 것의 자리 이름을 정하는 법. 주지 않으면 zoneOf(header·nav·footer·dialog·page). */
  zoneOf?: (el: Element) => string
}

export function watchPage(options: WatchOptions = {}): PageWatcher {
  const zone = options.zoneOf ?? zoneOf
  // 지금 화면의 측정값. 보이는 동안만 시간을 잰다(다른 탭에 가 있던 시간은 뺀다).
  const state: PageState = { path: '', pv: 0, visibleMs: 0, since: 0, depth: 0, errors: 0, sentMs: -1, sentDepth: -1 }
  let raf = 0
  let timers: number[] = []
  let settle = 0

  const leave = (): void => {
    window.cancelAnimationFrame(raf)
    timers.forEach((id) => window.clearTimeout(id))
    timers = []
    pause(state)
    report(state)
  }

  const navigate = (path: string): void => {
    if (state.path) leave()
    startPage()
    state.path = path
    state.pv = currentPage()
    state.visibleMs = 0
    state.since = document.visibilityState === 'visible' ? Date.now() : 0
    state.errors = 0
    state.sentMs = -1
    state.sentDepth = -1
    // 새 화면은 맨 위에서 시작한다 — 그리기가 끝난 뒤에 처음 보이는 깊이를 잰다.
    state.depth = 0
    raf = window.requestAnimationFrame(() => {
      state.depth = Math.max(state.depth, seenDepth())
    })
    timers = CHECKPOINTS_SEC.map((sec) =>
      window.setTimeout(() => {
        if (document.visibilityState !== 'visible') return
        report(state)
        // 기다리지 않고 바로 보낸다 — 이 값이 '떠나는 순간의 전송이 버려졌을 때' 남는 마지막 값이다.
        flush()
      }, sec * 1000),
    )
  }

  const onScroll = (): void => {
    state.depth = Math.max(state.depth, seenDepth())
    window.clearTimeout(settle)
    settle = window.setTimeout(() => {
      if (state.depth > state.sentDepth) report(state)
    }, SCROLL_SETTLE_MS)
  }

  // 탭을 가리거나 닫을 때 그때까지의 값을 남기고 바로 보낸다. 다시 돌아오면 이어서 잰다.
  const onVisibility = (): void => {
    if (document.visibilityState === 'hidden') {
      pause(state)
      report(state)
      flush(true)
    } else if (state.since === 0) {
      state.since = Date.now()
    }
  }
  const onPageHide = (): void => {
    pause(state)
    report(state)
    flush(true)
  }

  const onClick = (e: MouseEvent): void => {
    const target = e.target instanceof Element ? e.target : null
    const el = target?.closest<HTMLElement>('a, button, [role="button"], summary, [data-track]')
    if (!el) return
    // 누른 시점까지 본 시간·깊이도 같이 남긴다.
    report(state, CLICK_REPORT_GAP_MS)
    // innerText 는 줄이 바뀌는 곳을 띄어 준다(textContent 는 제목과 설명이 붙어 나온다).
    const label = (el.dataset.track || el.getAttribute('aria-label') || el.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 40)
    const tag = el.tagName.toLowerCase()
    const link = el instanceof HTMLAnchorElement ? hrefOf(el) : null
    track('click', {
      tag,
      label,
      zone: zone(el),
      ...(link ? { href: link.href, ext: link.ext } : {}),
    })
    // 링크는 곧 이 화면을 떠난다 — 떠나기 전에 지금 보낸다(떠나는 순간의 전송은 버려질 수 있다).
    if (link) flush()
  }

  const onError = (e: ErrorEvent): void => {
    if (state.errors >= MAX_ERRORS_PER_PAGE) return
    state.errors += 1
    track('js_error', { msg: String(e.message).slice(0, 150), src: String(e.filename).split('/').pop()?.slice(0, 60) ?? '' })
  }

  window.addEventListener('scroll', onScroll, { passive: true })
  document.addEventListener('visibilitychange', onVisibility)
  window.addEventListener('pagehide', onPageHide)
  document.addEventListener('click', onClick, true)
  window.addEventListener('error', onError)

  return {
    navigate,
    stop(): void {
      leave()
      state.path = ''
      window.clearTimeout(settle)
      window.removeEventListener('scroll', onScroll)
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('pagehide', onPageHide)
      document.removeEventListener('click', onClick, true)
      window.removeEventListener('error', onError)
    },
  }
}
