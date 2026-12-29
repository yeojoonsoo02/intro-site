// 방문 기록의 모양과 거르는 규칙. 서버(/api/track)·브라우저(lib/track.ts)·통계(siteStats.ts)가 같이 쓴다.
//
// /api/track 은 누구나 부를 수 있는 쓰기 통로다. 정해 둔 종류·길이·개수만 저장하고 나머지는 버린다.
// 기록에는 IP·입력한 글·연락처를 넣지 않는다 — 누가 왔는지가 아니라 무엇을 했는지만 본다.

export const EVENT_TYPES = [
  'session_start', // 방문 시작(어디서 왔는지·화면 크기·재방문 여부)
  'pageview', // 화면을 봄
  'page_leave', // 화면을 떠남(머문 시간·스크롤 깊이)
  'click', // 링크·버튼 누름
  'card_flip', // 홈 카드 뒤집음
  'chat_banner_show', // 채팅 초대 버튼이 뜸
  'chat_banner_dismiss', // 초대 버튼을 닫음
  'chat_open', // 채팅을 엶(어느 버튼으로)
  'chat_close', // 채팅을 닫음(열어 둔 시간·주고받은 수)
  'chat_send', // 질문을 보냄(추천 질문인지 직접 쳤는지)
  'chat_reply', // 답을 받음(걸린 시간·성공 여부)
  'chat_limit', // 질문 횟수가 다 됨
  'chat_login_click', // '로그인하면 더 많이' 누름
  'inquiry_open', // 문의 폼을 엶
  'inquiry_submit', // 문의를 보냄(성공 여부)
  'js_error', // 화면 오류
  'custom', // 사이트가 직접 남기는 기록(p.name 이 이름) — 다른 사이트의 window.visit(이름, 값)
] as const

export type EventType = (typeof EVENT_TYPES)[number]

/** 이 사이트의 대표 주소. 기록의 site 값이 없거나 이 값이면 소개 사이트 것이다. */
export const SITE_ROOT = 'yeojoonsoo02.com'
/**
 * 기록 스크립트(/t.js)를 넣어도 되는 다른 도메인. `*.yeojoonsoo02.com` 서브도메인은 적지 않아도 받는다.
 * 여기 없는 도메인에서 온 기록은 서버가 거절한다(www. 는 떼고 적는다).
 */
export const EXTRA_SITES: readonly string[] = []

/**
 * 요청을 보낸 페이지(Origin·Referer)가 어느 사이트인지. 받지 않는 곳이면 null.
 * 이 서버 자신(운영·미리보기·로컬)은 대표 주소로, 서브도메인·목록의 도메인은 그 주소로 적는다.
 */
export function siteOf(source: string, selfHost: string | null, extra: readonly string[] = EXTRA_SITES): string | null {
  let host: string
  try {
    host = new URL(source).hostname.toLowerCase().replace(/^www\./, '')
  } catch {
    return null
  }
  if (!host) return null
  const self = (selfHost ?? '').toLowerCase().split(':')[0].replace(/^www\./, '')
  if (host === SITE_ROOT || (self !== '' && host === self)) return SITE_ROOT
  if (host.endsWith(`.${SITE_ROOT}`)) return host
  return extra.includes(host) ? host : null
}
export type EventValue = string | number | boolean

export interface CleanEvent {
  type: EventType
  path: string
  lang: string
  /** 브라우저 시각(ms). 시계가 틀린 기기는 서버 시각으로 바뀐다. */
  t: number
  /** 세션 안에서의 순번 */
  seq: number
  /** 몇 번째로 본 화면인지 — 같은 화면의 pageview·page_leave·click 을 묶는다 */
  pv: number
  p: Record<string, EventValue>
}

export interface CleanBatch {
  sid: string
  vid: string
  /** 사이트 주인의 기기(?own=1 로 표시해 둔 브라우저) */
  own: boolean
  events: CleanEvent[]
}

const MAX_EVENTS = 30
const MAX_PROPS = 12
const MAX_VALUE = 200
const MAX_PATH = 200
const ID = /^[a-z0-9]{8,32}$/
const PROP_KEY = /^[a-z][a-zA-Z0-9_]{0,23}$/
const PAST_OK_MS = 60 * 60 * 1000
const FUTURE_OK_MS = 5 * 60 * 1000
const TYPES: ReadonlySet<string> = new Set(EVENT_TYPES)

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v)

const int = (v: unknown, max: number): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(Math.max(Math.trunc(v), 0), max) : 0

function cleanProps(raw: unknown): Record<string, EventValue> {
  const out: Record<string, EventValue> = {}
  if (!isRecord(raw)) return out
  for (const [key, val] of Object.entries(raw)) {
    if (Object.keys(out).length >= MAX_PROPS) break
    if (!PROP_KEY.test(key)) continue
    if (typeof val === 'string') out[key] = val.slice(0, MAX_VALUE)
    else if (typeof val === 'boolean') out[key] = val
    else if (typeof val === 'number' && Number.isFinite(val)) out[key] = val
  }
  return out
}

function cleanEvent(raw: unknown, now: number): CleanEvent | null {
  if (!isRecord(raw)) return null
  const { type, path, lang, t } = raw
  if (typeof type !== 'string' || !TYPES.has(type)) return null
  if (typeof path !== 'string' || !path.startsWith('/') || path.startsWith('//')) return null
  const inRange = typeof t === 'number' && t >= now - PAST_OK_MS && t <= now + FUTURE_OK_MS
  return {
    type: type as EventType,
    path: path.slice(0, MAX_PATH),
    lang: typeof lang === 'string' ? lang.slice(0, 5) : '',
    t: inRange ? (t as number) : now,
    seq: int(raw.seq, 100_000),
    pv: int(raw.pv, 10_000),
    p: cleanProps(raw.p),
  }
}

/** 브라우저가 보낸 묶음을 저장해도 되는 모양으로 거른다. 쓸 게 없으면 null. */
export function sanitizeBatch(body: unknown, now: number = Date.now()): CleanBatch | null {
  if (!isRecord(body)) return null
  const { sid, vid } = body
  if (typeof sid !== 'string' || !ID.test(sid)) return null
  if (typeof vid !== 'string' || !ID.test(vid)) return null
  if (!Array.isArray(body.events)) return null
  const events = body.events
    .slice(0, MAX_EVENTS)
    .map((e) => cleanEvent(e, now))
    .filter((e): e is CleanEvent => e !== null)
  if (events.length === 0) return null
  return { sid, vid, own: body.own === true, events }
}

export interface VisitRef {
  sid: string
  own: boolean
}

/** 채팅 요청에 같이 온 세션 번호. 채팅 로그를 방문 기록과 잇는 데만 쓴다. */
export function visitRef(body: unknown): VisitRef | null {
  if (!isRecord(body) || typeof body.sid !== 'string' || !ID.test(body.sid)) return null
  return { sid: body.sid, own: body.own === true }
}

export interface DeviceInfo {
  device: 'mobile' | 'tablet' | 'desktop'
  os: string
  browser: string
}

/** User-Agent 에서 기기 종류·운영체제·브라우저(인앱 포함)만 읽는다. 원문은 저장하지 않는다. */
export function deviceFromUa(ua: string): DeviceInfo {
  const os = /iPhone|iPad|iPod/.test(ua)
    ? 'iOS'
    : /Android/.test(ua)
      ? 'Android'
      : /Mac OS X/.test(ua)
        ? 'macOS'
        : /Windows/.test(ua)
          ? 'Windows'
          : /Linux|CrOS/.test(ua)
            ? 'Linux'
            : 'other'
  const device: DeviceInfo['device'] = /iPad|Tablet|SM-T|SM-X/.test(ua)
    ? 'tablet'
    : /Mobi|iPhone|Android/.test(ua)
      ? 'mobile'
      : 'desktop'
  // 인앱 브라우저가 먼저다 — UA에 Chrome·Safari 도 같이 적혀 있다.
  const browser = /KAKAOTALK/i.test(ua)
    ? 'KakaoTalk'
    : /Instagram/.test(ua)
      ? 'Instagram'
      : /NAVER\(inapp|NAVER\//.test(ua)
        ? 'Naver'
        : /FBAN|FBAV/.test(ua)
          ? 'Facebook'
          : /Line\//.test(ua)
            ? 'Line'
            : /SamsungBrowser/.test(ua)
              ? 'Samsung'
              : /Edg\//.test(ua)
                ? 'Edge'
                : /Whale\//.test(ua)
                  ? 'Whale'
                  : /Firefox\/|FxiOS/.test(ua)
                    ? 'Firefox'
                    : /Chrome\/|CriOS/.test(ua)
                      ? 'Chrome'
                      : /Safari\//.test(ua)
                        ? 'Safari'
                        : 'other'
  return { device, os, browser }
}

export interface RefSource {
  kind: 'direct' | 'internal' | 'search' | 'social' | 'other'
  host: string
}

const SEARCH = /(^|\.)(google\.[a-z.]+|bing\.com|duckduckgo\.com|yahoo\.[a-z.]+|yandex\.[a-z]+|baidu\.com)$|^(m\.)?search\.naver\.com$|^(m\.)?search\.daum\.net$/
const SOCIAL = /(^|\.)(instagram\.com|youtube\.com|youtu\.be|facebook\.com|threads\.net|threads\.com|linkedin\.com|lnkd\.in|github\.com|t\.co|x\.com|twitter\.com|kakao\.com|tistory\.com|velog\.io)$|^(m\.)?(blog|cafe)\.naver\.com$/

/** 이전 페이지 주소로 어디서 왔는지 나눈다. 호스트만 남기고 경로·검색어는 버린다. */
export function refSource(referrer: string, selfHost: string): RefSource {
  let host: string
  try {
    host = new URL(referrer).hostname.toLowerCase()
  } catch {
    return { kind: 'direct', host: '' }
  }
  const self = selfHost.toLowerCase().split(':')[0]
  if (host === self || host.endsWith(`.${self}`)) return { kind: 'internal', host }
  if (SEARCH.test(host)) return { kind: 'search', host }
  if (SOCIAL.test(host)) return { kind: 'social', host }
  return { kind: 'other', host }
}
