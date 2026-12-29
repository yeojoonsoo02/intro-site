// 쌓인 방문 기록(site_events)과 채팅 로그(chat_logs)를 통계로 바꾼다. 화면 없이 숫자만 만든다 —
// 보여 주는 쪽은 scripts/site-stats.ts.
import { SITE_ROOT, type CleanEvent, type RefSource } from './siteEvents'

export interface StoredEvent extends CleanEvent {
  sid: string
  vid: string
  own: boolean
  /** 서버가 받은 시각(ms) */
  at: number
  /** 나라 코드(Vercel 헤더) */
  c?: string
  /** 기기 종류 */
  d?: string
  /** 어느 사이트의 기록인지. 2026-12-29 이전 기록에는 없다(소개 사이트 것) */
  site?: string
}

export interface ChatLogRow {
  /** 2026-12-29 이전 기록에는 없다 */
  sid?: string
  at: number
  q: string
  a: string
  unanswered?: boolean
  /** 모델 호출이 실패해 대체 문장이 나간 대화 */
  failed?: boolean
}

export interface PageStat {
  path: string
  views: number
  /** 이 화면으로 들어온 세션 수 */
  entries: number
  /** 이 화면에서 끝난 세션 수 */
  exits: number
  avgMs: number
  avgScroll: number
}

export interface SessionPage {
  path: string
  at: number
  ms: number
  scroll: number
}

export interface SessionStat {
  sid: string
  vid: string
  own: boolean
  startedAt: number
  durationMs: number
  source: Pick<RefSource, 'kind' | 'host'>
  returning: boolean
  country: string
  device: string
  lang: string
  pages: SessionPage[]
  events: StoredEvent[]
  chats: ChatLogRow[]
}

export interface ChatStat {
  /** 초대 버튼이 뜬 세션 */
  bannerShown: number
  bannerDismissed: number
  /** 채팅을 연 세션 */
  opened: number
  openBySrc: Record<string, number>
  /** 어느 화면에서 열었나 */
  openByPath: Array<{ path: string; sessions: number }>
  /** 들어온 지 얼마 만에 처음 열었나(중앙값) */
  openAfterMedianMs: number | null
  /** 질문을 한 번이라도 보낸 세션 */
  sent: number
  /** 두 번 이상 보낸 세션 */
  sentTwice: number
  questions: number
  viaChip: number
  viaTyped: number
  chips: Array<{ chip: string; count: number }>
  replyMedianMs: number | null
  /** 화면에서 답을 못 받은 횟수(서버 오류·끊김) */
  errors: number
  /** 답은 갔지만 모델이 실패해 대체 문장이 나간 횟수(채팅 로그 기준) */
  modelFailures: number
  limitHit: number
  loginClicks: number
  inquiryOpened: number
  inquirySent: number
}

export interface SiteStats {
  totals: {
    visitors: number
    sessions: number
    pageviews: number
    returningVisitors: number
    singlePageSessions: number
    avgSessionMs: number
  }
  daily: Array<{ date: string; visitors: number; sessions: number; pageviews: number; chatOpens: number; questions: number }>
  sources: Array<{ kind: string; host: string; sessions: number }>
  devices: Array<{ key: string; sessions: number }>
  countries: Array<{ key: string; sessions: number }>
  langs: Array<{ key: string; sessions: number }>
  pages: PageStat[]
  flows: Array<{ from: string; to: string; count: number }>
  clicks: Array<{ label: string; zone: string; href: string; count: number; sessions: number }>
  /** 사이트가 직접 남긴 기록(custom)을 이름별로 */
  customs: Array<{ name: string; count: number; sessions: number }>
  chat: ChatStat
  sessions: SessionStat[]
}

const str = (v: unknown): string => (typeof v === 'string' ? v : '')
const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0)

function seoulDate(ms: number): string {
  return new Date(ms + 9 * 3600_000).toISOString().slice(0, 10)
}

function median(values: number[]): number | null {
  if (values.length === 0) return null
  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  return sorted.length % 2 ? sorted[mid] : Math.round((sorted[mid - 1] + sorted[mid]) / 2)
}

function tally(keys: string[]): Array<{ key: string; sessions: number }> {
  const map = new Map<string, number>()
  for (const k of keys) map.set(k, (map.get(k) ?? 0) + 1)
  return [...map].map(([key, sessions]) => ({ key, sessions })).sort((a, b) => b.sessions - a.sessions || a.key.localeCompare(b.key))
}

function buildSession(sid: string, list: StoredEvent[], chats: ChatLogRow[]): SessionStat {
  const events = [...list].sort((a, b) => a.t - b.t || a.seq - b.seq)
  const start = events.find((e) => e.type === 'session_start')
  const first = events[0]
  const last = events[events.length - 1]

  // 화면마다 pageview 하나, 떠날 때마다 page_leave 가 여러 번 올 수 있다(탭을 가렸다 다시 봄) — 가장 큰 값이 최종이다.
  const pages: SessionPage[] = []
  const byPv = new Map<number, SessionPage>()
  for (const e of events) {
    if (e.type === 'pageview') {
      const page: SessionPage = { path: e.path, at: e.t, ms: 0, scroll: 0 }
      pages.push(page)
      byPv.set(e.pv, page)
    } else if (e.type === 'page_leave') {
      const page = byPv.get(e.pv)
      if (!page) continue
      page.ms = Math.max(page.ms, num(e.p.ms))
      page.scroll = Math.max(page.scroll, num(e.p.scroll))
    }
  }

  return {
    sid,
    vid: first.vid,
    own: events.some((e) => e.own),
    startedAt: first.t,
    durationMs: last.t - first.t,
    source: { kind: (str(start?.p.refKind) || 'direct') as RefSource['kind'], host: str(start?.p.refHost) },
    returning: start?.p.returning === true,
    country: first.c ?? '',
    device: first.d ?? '',
    lang: first.lang,
    pages,
    events,
    chats: chats.filter((c) => c.sid === sid).sort((a, b) => a.at - b.at),
  }
}

const siteName = (e: StoredEvent): string => e.site || SITE_ROOT

/** 한 사이트의 기록만. 사이트 이름이 없는 옛 기록은 소개 사이트 것으로 본다. */
export function eventsOfSite(all: StoredEvent[], site: string): StoredEvent[] {
  return all.filter((e) => siteName(e) === site)
}

/** 사이트별 방문자·방문·화면 수(방문이 많은 순). 기록이 있는 사이트만 나온다. */
export function siteTotals(all: StoredEvent[], opts: { includeOwn?: boolean } = {}): Array<{ site: string; visitors: number; sessions: number; pageviews: number }> {
  return [...new Set(all.map(siteName))]
    .map((site) => {
      const t = buildStats(eventsOfSite(all, site), [], opts).totals
      return { site, visitors: t.visitors, sessions: t.sessions, pageviews: t.pageviews }
    })
    .filter((x) => x.sessions > 0)
    .sort((a, b) => b.sessions - a.sessions || b.pageviews - a.pageviews || a.site.localeCompare(b.site))
}

export function buildStats(all: StoredEvent[], chats: ChatLogRow[], opts: { includeOwn?: boolean } = {}): SiteStats {
  const bySid = new Map<string, StoredEvent[]>()
  for (const e of all) {
    const list = bySid.get(e.sid)
    if (list) list.push(e)
    else bySid.set(e.sid, [e])
  }
  const sessions = [...bySid]
    .map(([sid, list]) => buildSession(sid, list, chats))
    .filter((s) => opts.includeOwn || !s.own)
    .sort((a, b) => a.startedAt - b.startedAt)
  const events = sessions.flatMap((s) => s.events)
  const has = (s: SessionStat, type: StoredEvent['type']): boolean => s.events.some((e) => e.type === type)
  const countOf = (type: StoredEvent['type']): number => sessions.filter((s) => has(s, type)).length

  // 화면별
  const pageMap = new Map<string, { views: number; entries: number; exits: number; ms: number; scroll: number }>()
  const flowMap = new Map<string, number>()
  for (const s of sessions) {
    s.pages.forEach((p, i) => {
      const stat = pageMap.get(p.path) ?? { views: 0, entries: 0, exits: 0, ms: 0, scroll: 0 }
      stat.views += 1
      stat.ms += p.ms
      stat.scroll += p.scroll
      if (i === 0) stat.entries += 1
      if (i === s.pages.length - 1) stat.exits += 1
      pageMap.set(p.path, stat)
      const next = s.pages[i + 1]
      if (next && next.path !== p.path) {
        const key = `${p.path}\n${next.path}`
        flowMap.set(key, (flowMap.get(key) ?? 0) + 1)
      }
    })
  }
  const pages: PageStat[] = [...pageMap]
    .map(([path, v]) => ({ path, views: v.views, entries: v.entries, exits: v.exits, avgMs: Math.round(v.ms / v.views), avgScroll: Math.round(v.scroll / v.views) }))
    .sort((a, b) => b.views - a.views || a.path.localeCompare(b.path))
  const flows = [...flowMap]
    .map(([key, count]) => ({ from: key.split('\n')[0], to: key.split('\n')[1], count }))
    .sort((a, b) => b.count - a.count)

  // 누른 것
  const clickMap = new Map<string, { label: string; zone: string; href: string; count: number; sids: Set<string> }>()
  for (const e of events) {
    if (e.type !== 'click') continue
    const label = str(e.p.label)
    const zone = str(e.p.zone)
    const href = str(e.p.href)
    const key = `${zone}\n${label}\n${href}`
    const stat = clickMap.get(key) ?? { label, zone, href, count: 0, sids: new Set<string>() }
    stat.count += 1
    stat.sids.add(e.sid)
    clickMap.set(key, stat)
  }
  const clicks = [...clickMap.values()]
    .map((c) => ({ label: c.label, zone: c.zone, href: c.href, count: c.count, sessions: c.sids.size }))
    .sort((a, b) => b.count - a.count)

  const customMap = new Map<string, { count: number; sids: Set<string> }>()
  for (const e of events) {
    if (e.type !== 'custom') continue
    const name = str(e.p.name) || '(이름 없음)'
    const stat = customMap.get(name) ?? { count: 0, sids: new Set<string>() }
    stat.count += 1
    stat.sids.add(e.sid)
    customMap.set(name, stat)
  }
  const customs = [...customMap]
    .map(([name, c]) => ({ name, count: c.count, sessions: c.sids.size }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))

  // 채팅
  const sends = events.filter((e) => e.type === 'chat_send')
  const replies = events.filter((e) => e.type === 'chat_reply')
  const openBySrc: Record<string, number> = {}
  const openPaths: string[] = []
  const openAfter: number[] = []
  for (const s of sessions) {
    const open = s.events.find((e) => e.type === 'chat_open')
    if (!open) continue
    const src = str(open.p.src) || 'unknown'
    openBySrc[src] = (openBySrc[src] ?? 0) + 1
    openPaths.push(open.path)
    openAfter.push(open.t - s.startedAt)
  }
  const chipMap = new Map<string, number>()
  for (const e of sends) {
    if (e.p.via !== 'chip') continue
    const chip = str(e.p.chip) || 'unknown'
    chipMap.set(chip, (chipMap.get(chip) ?? 0) + 1)
  }
  const sendsBySid = (s: SessionStat): number => s.events.filter((e) => e.type === 'chat_send').length
  const chat: ChatStat = {
    bannerShown: countOf('chat_banner_show'),
    bannerDismissed: countOf('chat_banner_dismiss'),
    opened: countOf('chat_open'),
    openBySrc,
    openByPath: tally(openPaths).map((x) => ({ path: x.key, sessions: x.sessions })),
    openAfterMedianMs: median(openAfter),
    sent: sessions.filter((s) => sendsBySid(s) >= 1).length,
    sentTwice: sessions.filter((s) => sendsBySid(s) >= 2).length,
    questions: sends.length,
    viaChip: sends.filter((e) => e.p.via === 'chip').length,
    viaTyped: sends.filter((e) => e.p.via === 'typed').length,
    chips: [...chipMap].map(([chip, count]) => ({ chip, count })).sort((a, b) => b.count - a.count),
    replyMedianMs: median(replies.filter((e) => e.p.ok === true).map((e) => num(e.p.ms))),
    errors: replies.filter((e) => e.p.ok !== true).length,
    modelFailures: sessions.reduce((n, s) => n + s.chats.filter((c) => c.failed).length, 0),
    limitHit: countOf('chat_limit'),
    loginClicks: countOf('chat_login_click'),
    inquiryOpened: countOf('inquiry_open'),
    inquirySent: sessions.filter((s) => s.events.some((e) => e.type === 'inquiry_submit' && e.p.ok === true)).length,
  }

  // 날짜별(한국 날짜)
  const dayMap = new Map<string, { vids: Set<string>; sessions: number; pageviews: number; chatOpens: number; questions: number }>()
  for (const s of sessions) {
    const date = seoulDate(s.startedAt)
    const day = dayMap.get(date) ?? { vids: new Set<string>(), sessions: 0, pageviews: 0, chatOpens: 0, questions: 0 }
    day.vids.add(s.vid)
    day.sessions += 1
    day.pageviews += s.pages.length
    day.chatOpens += has(s, 'chat_open') ? 1 : 0
    day.questions += sendsBySid(s)
    dayMap.set(date, day)
  }
  const daily = [...dayMap]
    .map(([date, d]) => ({ date, visitors: d.vids.size, sessions: d.sessions, pageviews: d.pageviews, chatOpens: d.chatOpens, questions: d.questions }))
    .sort((a, b) => a.date.localeCompare(b.date))

  const sourceMap = new Map<string, number>()
  for (const s of sessions) {
    const key = `${s.source.kind}\n${s.source.host}`
    sourceMap.set(key, (sourceMap.get(key) ?? 0) + 1)
  }

  return {
    totals: {
      visitors: new Set(sessions.map((s) => s.vid)).size,
      sessions: sessions.length,
      pageviews: sessions.reduce((n, s) => n + s.pages.length, 0),
      returningVisitors: new Set(sessions.filter((s) => s.returning).map((s) => s.vid)).size,
      singlePageSessions: sessions.filter((s) => s.pages.length <= 1).length,
      avgSessionMs: sessions.length ? Math.round(sessions.reduce((n, s) => n + s.durationMs, 0) / sessions.length) : 0,
    },
    daily,
    sources: [...sourceMap]
      .map(([key, n]) => ({ kind: key.split('\n')[0], host: key.split('\n')[1], sessions: n }))
      .sort((a, b) => b.sessions - a.sessions || a.kind.localeCompare(b.kind)),
    devices: tally(sessions.map((s) => s.device || '모름')),
    countries: tally(sessions.map((s) => s.country || '모름')),
    langs: tally(sessions.map((s) => s.lang || '모름')),
    pages,
    flows,
    customs,
    clicks,
    chat,
    sessions,
  }
}
