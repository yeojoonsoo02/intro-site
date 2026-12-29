// 브라우저 쪽 방문 기록. track() 으로 쌓고, 몇 초에 한 번 그리고 화면을 떠날 때 /api/track 으로 묶어 보낸다.
//
// 남기는 것: 본 화면·머문 시간·스크롤·누른 버튼 이름·채팅을 열고 보낸 횟수. 남기지 않는 것: 입력한 글, IP, 연락처.
// 방문자 번호(vid)·세션 번호(sid)는 이 브라우저에서 만든 무작위 글자라 사람을 가리키지 않는다.
// 추적 거부 신호(GPC·DNT)를 켠 브라우저와 자동화 브라우저에서는 아무것도 보내지 않는다.
import { refSource, type EventType, type EventValue } from './siteEvents'

const VID_KEY = 'visit.vid'
const VISITS_KEY = 'visit.count'
const OWN_KEY = 'visit.own'
const SESSION_KEY = 'visit.session'
const SESSION_IDLE_MS = 30 * 60 * 1000
// 쌓고 나서 보내기까지 기다리는 시간. 짧게 둔다 — 들어오자마자 나가는 방문도 '방문 시작'은 남아야 한다.
const FLUSH_DELAY_MS = 2000
const BATCH_SIZE = 30

interface SessionState {
  id: string
  last: number
  seq: number
  pv: number
}

interface QueuedEvent {
  type: EventType
  path: string
  lang: string
  t: number
  seq: number
  pv: number
  p: Record<string, EventValue>
}

// 보낼 곳. 다른 사이트에 넣는 스크립트(embed/tracker.ts)는 스크립트를 받아 온 곳으로 바꾼다.
let endpoint = '/api/track'
// 다른 주소로 보낼 때는 text/plain 으로 보낸다 — 브라우저가 사전 확인(OPTIONS) 없이 바로 보낸다.
let bodyType = 'application/json'

/** 기록을 보낼 주소를 바꾼다(다른 사이트에서 쓸 때). 첫 기록 전에 부른다. */
export function configureTrack(opts: { endpoint: string }): void {
  endpoint = opts.endpoint
  bodyType = new URL(endpoint, location.href).origin === location.origin ? 'application/json' : 'text/plain'
}

let session: SessionState | null = null
let vid = ''
let own = false
let off: boolean | null = null
let queue: QueuedEvent[] = []
let timer: number | null = null

function newId(): string {
  const bytes = new Uint8Array(12)
  crypto.getRandomValues(bytes)
  return Array.from(bytes, (b) => (b % 36).toString(36)).join('')
}

// 저장소를 못 쓰는 브라우저(사생활 보호 모드 일부)에서는 탭이 열려 있는 동안만 메모리에 둔다.
function read(store: 'local' | 'session', key: string): string | null {
  try {
    return (store === 'local' ? localStorage : sessionStorage).getItem(key)
  } catch {
    return null
  }
}
function write(store: 'local' | 'session', key: string, value: string | null): void {
  try {
    const s = store === 'local' ? localStorage : sessionStorage
    if (value === null) s.removeItem(key)
    else s.setItem(key, value)
  } catch {
    // 저장 못 해도 기록은 계속한다
  }
}

/** 이 브라우저에서 기록을 꺼야 하는지 */
function isOff(): boolean {
  if (off !== null) return off
  if (typeof window === 'undefined') return true
  const nav = navigator as Navigator & { globalPrivacyControl?: boolean }
  off = nav.webdriver === true || nav.globalPrivacyControl === true || nav.doNotTrack === '1'
  return off
}

function saveSession(): void {
  if (session) write('session', SESSION_KEY, JSON.stringify(session))
}

/** 이 브라우저에 전에 온 적이 있는지(방문자 번호가 이미 있었는지) */
let returning = false
let booted = false

// 페이지를 불러온 뒤 처음 한 번: 방문자 번호·내 기기 표시를 읽고, 이어 갈 세션이 있으면 되살린다.
function boot(now: number): void {
  booted = true
  // ?own=1 로 들어오면 이 브라우저를 내 기기로 적어 둔다(?own=0 으로 지움). 통계에서 빼려고.
  const flag = new URLSearchParams(location.search).get('own')
  if (flag === '1') write('local', OWN_KEY, '1')
  if (flag === '0') write('local', OWN_KEY, null)
  own = read('local', OWN_KEY) === '1'

  const known = read('local', VID_KEY)
  returning = known !== null
  vid = known ?? newId()
  if (!known) write('local', VID_KEY, vid)

  try {
    const saved = JSON.parse(read('session', SESSION_KEY) ?? 'null') as SessionState | null
    if (saved && typeof saved.id === 'string' && now - saved.last < SESSION_IDLE_MS) session = saved
  } catch {
    session = null
  }
}

/** 세션을 이어 가거나(30분 안에 다시 움직임) 새로 연다. 새로 열면 '방문 시작'을 남긴다. */
function ensureSession(): SessionState {
  const now = Date.now()
  if (!booted) boot(now)
  if (session && now - session.last < SESSION_IDLE_MS) return session

  // 탭을 열어 둔 채 30분 넘게 쉬었다 돌아온 경우도 새 방문으로 센다 — 그때는 재방문이다.
  const again = returning || session !== null
  const visits = (Number(read('local', VISITS_KEY)) || 0) + 1
  write('local', VISITS_KEY, String(visits))

  session = { id: newId(), last: now, seq: 0, pv: 0 }
  const ref = refSource(document.referrer, location.host)
  const utm = new URLSearchParams(location.search)
  const p: Record<string, EventValue> = {
    refKind: ref.kind,
    refHost: ref.host,
    returning: again,
    visitN: visits,
    vw: window.innerWidth,
    vh: window.innerHeight,
    tz: Intl.DateTimeFormat().resolvedOptions().timeZone ?? '',
    navLang: navigator.language ?? '',
    dark: window.matchMedia('(prefers-color-scheme: dark)').matches,
  }
  for (const [param, key] of [['utm_source', 'utmSource'], ['utm_medium', 'utmMedium'], ['utm_campaign', 'utmCampaign']] as const) {
    const value = utm.get(param)
    if (value) p[key] = value.slice(0, 60)
  }
  push('session_start', p)
  return session
}

function push(type: EventType, p: Record<string, EventValue>): void {
  if (!session) return
  session.seq += 1
  session.last = Date.now()
  queue.push({
    type,
    path: location.pathname,
    lang: document.documentElement.lang || '',
    t: session.last,
    seq: session.seq,
    pv: session.pv,
    p,
  })
  saveSession()
  if (timer === null) timer = window.setTimeout(() => flush(), FLUSH_DELAY_MS)
}

/** 기록 하나를 남긴다. p 에는 짧은 글자·숫자·참거짓만 넣는다(입력한 글은 넣지 않는다). */
export function track(type: EventType, p: Record<string, EventValue> = {}): void {
  if (isOff()) return
  const s = ensureSession()
  // 탭을 열어 둔 채 오래 쉬다 돌아와 새 방문이 시작된 경우 — 보고 있던 화면부터 다시 적는다.
  if (s.pv === 0) {
    s.pv = 1
    push('pageview', { resumed: true })
  }
  push(type, p)
}

/** 새 화면을 보기 시작했다고 알린다 — 화면 순번을 올리고 '화면 보기'를 남긴다. */
export function startPage(): void {
  if (isOff()) return
  const s = ensureSession()
  s.pv += 1
  push('pageview', {})
}

/** 지금 화면의 순번. 떠난 뒤에 남기는 기록(page_leave)이 어느 화면 것인지 적을 때 쓴다. */
export function currentPage(): number {
  return session?.pv ?? 0
}

/** 지난 화면에 대한 기록을 그 화면의 경로·순번으로 남긴다(이미 다음 화면으로 넘어온 뒤라 지금 주소를 못 쓴다). */
export function trackFor(page: { path: string; pv: number }, type: EventType, p: Record<string, EventValue>): void {
  if (isOff() || !session) return
  push(type, p)
  const last = queue[queue.length - 1]
  last.path = page.path
  last.pv = Math.min(page.pv, session.pv)
}

/** 쌓인 기록을 보낸다. 화면을 떠나는 중이면 beacon 으로 — 페이지가 닫혀도 전송이 끝난다. */
export function flush(leaving = false): void {
  if (timer !== null) {
    window.clearTimeout(timer)
    timer = null
  }
  if (!session || queue.length === 0) return
  const pending = queue
  queue = []
  for (let i = 0; i < pending.length; i += BATCH_SIZE) {
    const body = JSON.stringify({ sid: session.id, vid, own, events: pending.slice(i, i + BATCH_SIZE) })
    if (leaving && typeof navigator.sendBeacon === 'function') {
      navigator.sendBeacon(endpoint, new Blob([body], { type: bodyType }))
    } else {
      // 기록이 실패해도 화면에는 아무 일도 없어야 한다.
      void fetch(endpoint, { method: 'POST', headers: { 'Content-Type': bodyType }, body, keepalive: true, credentials: 'same-origin' }).catch(() => undefined)
    }
  }
}

/** 채팅 로그와 방문 기록을 잇는 세션 번호. 기록을 끈 브라우저면 null. */
export function trackingSession(): { sid: string; own: boolean } | null {
  if (isOff()) return null
  return { sid: ensureSession().id, own }
}
