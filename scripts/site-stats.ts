/**
 * 방문 통계 보기 — 쌓인 방문 기록(site_events)과 채팅 로그(chat_logs)를 읽어 요약과 방문별 흐름을 보여 준다.
 *
 *   npm run stats                  # 지난 14일, 내 기기 빼고
 *   npm run stats -- --days 30     # 기간
 *   npm run stats -- --site gage.yeojoonsoo02.com   # 다른 사이트(기록 스크립트 /t.js 를 넣은 곳)
 *   npm run stats -- --all         # 내 기기(?own=1 로 표시한 브라우저)도 포함
 *   npm run stats -- --no-html     # 터미널 요약만
 *
 * 터미널에 요약을 찍고, 자세한 판(방문 하나하나의 흐름·대화)은 site-stats/report.html 로 쓴다.
 * 그 파일에는 방문자가 친 질문이 들어 있다 — 저장소에 올리지 않는다(.gitignore).
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { adminDb, Timestamp } from '@/lib/firebaseAdmin'
import { buildStats, eventsOfSite, siteTotals, type ChatLogRow, type SessionStat, type SiteStats, type StoredEvent } from '@/lib/siteStats'
import { SITE_ROOT } from '@/lib/siteEvents'
import type { EventType } from '@/lib/siteEvents'
import ko from '@/locales/ko.json'

const args = process.argv.slice(2)
const flag = (name: string): boolean => args.includes(`--${name}`)
const option = (name: string, fallback: number): number => {
  const i = args.indexOf(`--${name}`)
  const n = i >= 0 ? Number(args[i + 1]) : Number.NaN
  return Number.isFinite(n) && n > 0 ? n : fallback
}
const DAYS = option('days', 14)
const INCLUDE_OWN = flag('all')
const textOption = (name: string): string | null => {
  const i = args.indexOf(`--${name}`)
  const v = i >= 0 ? args[i + 1] : undefined
  return v && !v.startsWith('--') ? v.toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/.*$/, '') : null
}
// 볼 사이트. 주지 않으면 소개 사이트.
const SITE = textOption('site') ?? SITE_ROOT
const IS_HOME = SITE === SITE_ROOT
const OUT_DIR = 'site-stats'

const millis = (v: unknown): number => (v instanceof Timestamp ? v.toMillis() : 0)

async function load(sinceMs: number): Promise<{ events: StoredEvent[]; chats: ChatLogRow[] }> {
  if (!adminDb) throw new Error('FIREBASE_SERVICE_ACCOUNT_KEY 가 없습니다(.env.local).')
  const since = Timestamp.fromMillis(sinceMs)
  const [eventSnap, chatSnap] = await Promise.all([
    adminDb.collection('site_events').where('at', '>=', since).orderBy('at').get(),
    adminDb.collection('chat_logs').where('createdAt', '>=', since).orderBy('createdAt').get(),
  ])
  const events = eventSnap.docs.map((doc) => {
    const d = doc.data()
    return {
      sid: String(d.sid),
      vid: String(d.vid),
      own: d.own === true,
      type: d.type as EventType,
      path: String(d.path ?? ''),
      lang: String(d.lang ?? ''),
      t: Number(d.t) || millis(d.at),
      at: millis(d.at),
      seq: Number(d.seq) || 0,
      pv: Number(d.pv) || 0,
      p: (d.p ?? {}) as StoredEvent['p'],
      c: typeof d.c === 'string' ? d.c : '',
      d: typeof d.d === 'string' ? d.d : '',
      ...(typeof d.site === 'string' && d.site ? { site: d.site } : {}),
    } satisfies StoredEvent
  })
  const chats = chatSnap.docs.map((doc) => {
    const d = doc.data()
    return {
      sid: typeof d.sid === 'string' ? d.sid : undefined,
      at: millis(d.createdAt),
      q: String(d.question ?? ''),
      a: String(d.answer ?? ''),
      unanswered: d.unanswered === true,
      failed: d.failed === true,
    } satisfies ChatLogRow
  })
  return { events, chats }
}

// ── 글로 풀기 ─────────────────────────────────────────────

const kst = (ms: number): string => new Date(ms + 9 * 3600_000).toISOString().slice(5, 16).replace('T', ' ')
const clock = (ms: number): string => new Date(ms + 9 * 3600_000).toISOString().slice(11, 19)
const dur = (ms: number): string => {
  if (ms > 0 && ms < 10_000) return `${(ms / 1000).toFixed(1)}초`
  const s = Math.round(ms / 1000)
  return s < 60 ? `${s}초` : `${Math.floor(s / 60)}분 ${s % 60}초`
}
const pct = (part: number, whole: number): string => (whole ? `${Math.round((part / whole) * 100)}%` : '-')

const SOURCE_NAME: Record<string, string> = { direct: '직접(주소 입력·앱)', internal: '내 다른 사이트', search: '검색', social: 'SNS·블로그', other: '다른 사이트' }
const OPEN_NAME: Record<string, string> = { home_cta: '홈 버튼', about_cta: '소개 페이지 버튼', banner: '10초 뒤 초대 버튼', menu: '메뉴', cta: '본문 버튼' }
const labels = ko as Record<string, string>
const chipName = (key: string): string => labels[key] ?? key
const sourceName = (s: { kind: string; host: string }): string => (s.host ? `${SOURCE_NAME[s.kind] ?? s.kind} · ${s.host}` : (SOURCE_NAME[s.kind] ?? s.kind))

/** 기록 하나를 사람이 읽는 한 줄로 */
function describe(e: StoredEvent): string {
  const p = e.p
  switch (e.type) {
    case 'session_start':
      return `방문 시작 — ${sourceName({ kind: String(p.refKind ?? 'direct'), host: String(p.refHost ?? '') })}${p.returning ? ' · 재방문' : ' · 첫 방문'} · 화면 ${p.vw}×${p.vh}${p.utmSource ? ` · utm ${p.utmSource}` : ''}`
    case 'pageview':
      return `화면 봄 ${e.path}`
    case 'page_leave':
      return `화면 떠남 ${e.path} — ${dur(Number(p.ms) || 0)} 봄, ${p.scroll}%까지 내려감`
    case 'click':
      return `누름 [${p.zone}] "${p.label}"${p.href ? ` → ${p.href}` : ''}`
    case 'card_flip':
      return `홈 카드 뒤집음(${p.by === 'swipe' ? '밀어서' : '키보드'}) → ${p.back ? '뒷면' : '앞면'}`
    case 'chat_banner_show':
      return '채팅 초대 버튼이 뜸'
    case 'chat_banner_dismiss':
      return '초대 버튼을 닫음'
    case 'chat_open':
      return `채팅 엶 — ${OPEN_NAME[String(p.src)] ?? p.src}`
    case 'chat_close':
      return `채팅 닫음 — ${dur(Number(p.ms) || 0)} 열어 둠, 질문 ${p.turns}개`
    case 'chat_send':
      return p.via === 'chip' ? `질문 ${p.turn} 보냄 — 추천 질문 "${chipName(String(p.chip))}"` : `질문 ${p.turn} 보냄 — 직접 침(${p.len}자)`
    case 'chat_reply':
      return p.ok ? `답 받음 — ${dur(Number(p.ms) || 0)} 걸림${p.inquiry ? ' · 문의 버튼 붙음' : ''}` : `답 실패(${p.status})`
    case 'chat_limit':
      return '질문 횟수가 다 됨'
    case 'chat_login_click':
      return "'로그인하면 더 많이' 누름"
    case 'inquiry_open':
      return '문의 폼 엶'
    case 'inquiry_submit':
      return p.ok ? `문의 보냄(${p.product}·${p.budget})` : `문의 실패(${p.status})`
    case 'js_error':
      return `화면 오류 — ${p.msg}`
    case 'custom': {
      const rest = Object.entries(p).filter(([k]) => k !== 'name').map(([k, v]) => `${k}=${v}`).join(' · ')
      return `직접 남긴 기록 — ${p.name}${rest ? ` (${rest})` : ''}`
    }
    default:
      return e.type
  }
}

function textSummary(s: SiteStats, unlinkedChats: number): string {
  const t = s.totals
  const c = s.chat
  const lines: string[] = []
  lines.push(`방문 통계 — ${SITE} · 지난 ${DAYS}일${INCLUDE_OWN ? '(내 기기 포함)' : '(내 기기 제외)'}`)
  lines.push('')
  lines.push(`방문자 ${t.visitors}명 · 방문 ${t.sessions}번 · 화면 ${t.pageviews}개 · 재방문 ${t.returningVisitors}명`)
  lines.push(`한 화면만 보고 나감 ${t.singlePageSessions}번(${pct(t.singlePageSessions, t.sessions)}) · 평균 ${dur(t.avgSessionMs)} 머묾`)
  lines.push('')
  lines.push('어디서 왔나')
  for (const x of s.sources.slice(0, 8)) lines.push(`  ${String(x.sessions).padStart(3)}  ${sourceName(x)}`)
  lines.push('')
  lines.push('화면별 (조회 · 들어옴 · 여기서 나감 · 평균 머문 시간 · 평균 깊이)')
  for (const p of s.pages.slice(0, 15)) lines.push(`  ${String(p.views).padStart(3)} · ${String(p.entries).padStart(2)} · ${String(p.exits).padStart(2)} · ${dur(p.avgMs).padStart(8)} · ${String(p.avgScroll).padStart(3)}%  ${p.path}`)
  lines.push('')
  if (IS_HOME) {
    lines.push('채팅')
    lines.push(`  방문 ${t.sessions} → 엶 ${c.opened}(${pct(c.opened, t.sessions)}) → 질문 보냄 ${c.sent}(${pct(c.sent, c.opened)}) → 두 번 이상 ${c.sentTwice}(${pct(c.sentTwice, c.sent)})`)
    lines.push(`  초대 버튼 뜸 ${c.bannerShown} · 닫음 ${c.bannerDismissed} · 문의 폼 엶 ${c.inquiryOpened} · 문의 보냄 ${c.inquirySent}`)
    lines.push(`  연 곳: ${Object.entries(c.openBySrc).map(([k, n]) => `${OPEN_NAME[k] ?? k} ${n}`).join(' · ') || '-'}`)
    lines.push(`  연 화면: ${c.openByPath.map((x) => `${x.path} ${x.sessions}`).join(' · ') || '-'} · 들어와서 열기까지 중앙값 ${c.openAfterMedianMs === null ? '-' : dur(c.openAfterMedianMs)}`)
    lines.push(`  질문 ${c.questions}개(추천 ${c.viaChip} · 직접 ${c.viaTyped}) · 답 중앙값 ${c.replyMedianMs === null ? '-' : dur(c.replyMedianMs)} · 답 못 받음 ${c.errors} · AI 실패(대체 문장) ${c.modelFailures} · 한도 ${c.limitHit}`)
    for (const chip of c.chips) lines.push(`    ${String(chip.count).padStart(3)}  "${chipName(chip.chip)}"`)
    if (unlinkedChats) lines.push(`  방문 기록과 이어지지 않은 대화 ${unlinkedChats}건(기록을 끈 브라우저이거나 기록 기능 이전)`)
    lines.push('')
  }
  if (s.customs.length) {
    lines.push('직접 남긴 기록 (횟수 · 방문 수)')
    for (const k of s.customs.slice(0, 15)) lines.push(`  ${String(k.count).padStart(3)} · ${String(k.sessions).padStart(2)}  ${k.name}`)
    lines.push('')
  }
  lines.push('많이 누른 것')
  for (const k of s.clicks.slice(0, 12)) lines.push(`  ${String(k.count).padStart(3)}  [${k.zone}] "${k.label}"${k.href ? ` → ${k.href}` : ''}`)
  return lines.join('\n')
}

// ── HTML ─────────────────────────────────────────────────

const esc = (v: unknown): string => String(v ?? '').replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch] ?? ch)

function table(head: string[], rows: Array<Array<string | number>>, numeric: number[] = []): string {
  if (rows.length === 0) return '<p class="none">아직 기록이 없습니다.</p>'
  const cls = (i: number): string => (numeric.includes(i) ? ' class="n"' : '')
  return `<table><thead><tr>${head.map((h, i) => `<th${cls(i)}>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows
    .map((r) => `<tr>${r.map((cell, i) => `<td${cls(i)}>${esc(cell)}</td>`).join('')}</tr>`)
    .join('')}</tbody></table>`
}

function sessionBlock(s: SessionStat): string {
  const flow = s.pages.map((p) => `${esc(p.path)} <span class="dim">${dur(p.ms)}·${p.scroll}%</span>`).join(' → ')
  // 같은 화면의 '떠남'은 마지막 것만 보여 준다(탭을 가릴 때마다 생긴다).
  const lastLeave = new Map<number, number>()
  s.events.forEach((e, i) => {
    if (e.type === 'page_leave') lastLeave.set(e.pv, i)
  })
  const lines = s.events
    .filter((e, i) => e.type !== 'page_leave' || lastLeave.get(e.pv) === i)
    .map((e) => `<li><time>${clock(e.t)}</time><span class="k k-${e.type.split('_')[0]}">${esc(describe(e))}</span></li>`)
    .join('')
  const chats = s.chats
    .map((c) => `<div class="qa"><p class="q">${esc(c.q)}</p><p class="a">${esc(c.a)}${c.unanswered ? ' <em>못 답함</em>' : ''}${c.failed ? ' <em>AI 실패(대체 문장)</em>' : ''}</p></div>`)
    .join('')
  return `<details${s.chats.length || s.pages.length > 1 ? ' open' : ''}>
<summary><b>${kst(s.startedAt)}</b> ${esc(sourceName(s.source))} · ${esc(s.device || '기기 모름')} · ${esc(s.country || '-')} · ${esc(s.lang)} · ${s.returning ? '재방문' : '첫 방문'}${s.own ? ' · <em>내 기기</em>' : ''} — 화면 ${s.pages.length}개, ${dur(s.durationMs)}${s.chats.length ? `, 질문 ${s.chats.length}개` : ''}</summary>
<p class="flow">${flow || '화면 기록 없음'}</p>
<ol>${lines}</ol>
${chats ? `<div class="chats">${chats}</div>` : ''}
</details>`
}

function html(s: SiteStats, unlinked: ChatLogRow[], generatedAt: number): string {
  const t = s.totals
  const c = s.chat
  const funnel: Array<[string, number]> = [
    ['방문', t.sessions],
    ['채팅 엶', c.opened],
    ['질문 보냄', c.sent],
    ['두 번 이상 물음', c.sentTwice],
    ['문의 폼 엶', c.inquiryOpened],
    ['문의 보냄', c.inquirySent],
  ]
  const max = Math.max(1, t.sessions)
  // 채팅은 소개 사이트에만 있다.
  const chatSection = IS_HOME
    ? `<h2>채팅까지 가는 길</h2>
${funnel.map(([name, n]) => `<div class="bar"><span>${name}</span><i style="width:${(n / max) * 100}%"></i><span>${n} <span class="dim">${pct(n, t.sessions)}</span></span></div>`).join('')}
<div class="cols">
<div><h3>어느 버튼으로 열었나</h3>${table(['버튼', '방문'], Object.entries(c.openBySrc).map(([k, n]) => [OPEN_NAME[k] ?? k, n]), [1])}</div>
<div><h3>어느 화면에서 열었나</h3>${table(['화면', '방문'], c.openByPath.map((x) => [x.path, x.sessions]), [1])}</div>
<div><h3>어느 추천 질문을 눌렀나</h3>${table(['질문', '횟수'], c.chips.map((x) => [chipName(x.chip), x.count]), [1])}</div>
<div><h3>그 밖에</h3>${table(['항목', '값'], [
    ['질문 수(추천 / 직접)', `${c.questions} (${c.viaChip} / ${c.viaTyped})`],
    ['답 걸린 시간(중앙값)', c.replyMedianMs === null ? '-' : dur(c.replyMedianMs)],
    ['들어와서 채팅 열기까지(중앙값)', c.openAfterMedianMs === null ? '-' : dur(c.openAfterMedianMs)],
    ['답 못 받음(오류·끊김)', c.errors],
    ['AI 실패(대체 문장 나감)', c.modelFailures],
    ['질문 횟수 다 씀', c.limitHit],
    ['초대 버튼 뜸 / 닫음', `${c.bannerShown} / ${c.bannerDismissed}`],
    ["'로그인하면 더 많이' 누름", c.loginClicks],
  ], [1])}</div>
</div>
`
    : ''
  const customSection = s.customs.length
    ? `<h2>직접 남긴 기록</h2>${table(['이름', '횟수', '방문'], s.customs.map((x) => [x.name, x.count, x.sessions]), [1, 2])}
`
    : ''
  return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>방문 통계</title>
<style>
:root{--ink:#1c1b1a;--muted:#6b6862;--rule:#dedbd4;--paper:#faf9f6;--accent:#b5402c}
@media(prefers-color-scheme:dark){:root{--ink:#ecebe7;--muted:#9c988f;--rule:#34322e;--paper:#161514;--accent:#e2735d}}
*{box-sizing:border-box}body{margin:0;background:var(--paper);color:var(--ink);font:15px/1.6 Pretendard,-apple-system,"Apple SD Gothic Neo",sans-serif}
main{max-width:980px;margin:0 auto;padding:40px 20px 80px}
h1{font-size:26px;margin:0 0 4px}h2{font-size:18px;margin:48px 0 12px;padding-top:16px;border-top:2px solid var(--ink)}h3{font-size:14px;color:var(--muted);margin:24px 0 6px;font-weight:600}
.sub,.dim,.none{color:var(--muted)}.dim{font-size:12px}
.big{display:flex;flex-wrap:wrap;gap:8px 36px;margin:20px 0}.big div b{display:block;font-size:30px;line-height:1.2;font-variant-numeric:tabular-nums}.big div span{color:var(--muted);font-size:13px}
table{border-collapse:collapse;width:100%;font-size:14px}th,td{text-align:left;padding:6px 10px 6px 0;border-bottom:1px solid var(--rule);vertical-align:top;word-break:break-all}th{color:var(--muted);font-weight:600;font-size:12px}.n{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap;word-break:normal}
.cols{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:0 32px}
.bar{display:grid;grid-template-columns:130px 1fr 90px;gap:10px;align-items:center;margin:5px 0}.bar i{display:block;height:16px;background:var(--accent);min-width:2px}.bar span:last-child{font-variant-numeric:tabular-nums}
details{border-bottom:1px solid var(--rule);padding:10px 0}summary{cursor:pointer}summary em,.a em{color:var(--accent);font-style:normal;font-weight:600}
.flow{margin:8px 0 4px 18px}ol{list-style:none;margin:6px 0 6px 18px;padding:0;font-size:13.5px}li{display:flex;gap:12px;padding:1px 0}time{color:var(--muted);font-variant-numeric:tabular-nums;flex:none}
.k-chat,.k-inquiry{color:var(--accent)}.k-page{color:var(--muted)}
.chats{margin:8px 0 6px 18px;padding-left:12px;border-left:2px solid var(--accent)}.qa p{margin:2px 0}.q{font-weight:600}.a{color:var(--muted)}
</style></head><body><main>
<h1>방문 통계 <span class="dim">${esc(SITE)}</span></h1>
<p class="sub">지난 ${DAYS}일 · ${INCLUDE_OWN ? '내 기기 포함' : '내 기기 제외'} · ${kst(generatedAt)}에 만듦</p>
<div class="big">
<div><b>${t.visitors}</b><span>방문자</span></div><div><b>${t.sessions}</b><span>방문</span></div><div><b>${t.pageviews}</b><span>본 화면</span></div>
<div><b>${pct(t.singlePageSessions, t.sessions)}</b><span>한 화면만 보고 나감</span></div><div><b>${dur(t.avgSessionMs)}</b><span>평균 머문 시간</span></div>${IS_HOME ? `<div><b>${pct(c.opened, t.sessions)}</b><span>채팅을 연 방문</span></div>` : `<div><b>${t.returningVisitors}</b><span>재방문자</span></div>`}
</div>

${chatSection}${customSection}
<h2>날짜별</h2>
${IS_HOME ? table(['날짜', '방문자', '방문', '화면', '채팅 엶', '질문'], s.daily.map((d) => [d.date, d.visitors, d.sessions, d.pageviews, d.chatOpens, d.questions]), [1, 2, 3, 4, 5]) : table(['날짜', '방문자', '방문', '화면'], s.daily.map((d) => [d.date, d.visitors, d.sessions, d.pageviews]), [1, 2, 3])}

<h2>어디서, 무엇으로 왔나</h2>
<div class="cols">
<div><h3>들어온 곳</h3>${table(['곳', '방문'], s.sources.map((x) => [sourceName(x), x.sessions]), [1])}</div>
<div><h3>기기</h3>${table(['기기', '방문'], s.devices.map((x) => [x.key, x.sessions]), [1])}</div>
<div><h3>나라</h3>${table(['나라', '방문'], s.countries.map((x) => [x.key, x.sessions]), [1])}</div>
<div><h3>화면 언어</h3>${table(['언어', '방문'], s.langs.map((x) => [x.key, x.sessions]), [1])}</div>
</div>

<h2>화면별</h2>
<p class="sub">깊이는 화면 아래쪽이 문서의 몇 %까지 내려갔는지입니다. 스크롤이 없는 짧은 화면은 100%.</p>
${table(['화면', '조회', '여기로 들어옴', '여기서 나감', '평균 머문 시간', '평균 깊이'], s.pages.map((p) => [p.path, p.views, p.entries, p.exits, dur(p.avgMs), `${p.avgScroll}%`]), [1, 2, 3, 4, 5])}
<h3>화면에서 화면으로</h3>
${table(['에서', '로', '횟수'], s.flows.slice(0, 30).map((f) => [f.from, f.to, f.count]), [2])}

<h2>누른 것</h2>
${table(['자리', '이름', '가는 곳', '횟수', '방문'], s.clicks.slice(0, 60).map((k) => [k.zone, k.label, k.href, k.count, k.sessions]), [3, 4])}

<h2>방문 하나하나 <span class="dim">최근 순 · ${s.sessions.length}번</span></h2>
${[...s.sessions].reverse().map(sessionBlock).join('\n') || '<p class="none">아직 기록이 없습니다.</p>'}

${unlinked.length ? `<h2>방문 기록과 이어지지 않은 대화 <span class="dim">${unlinked.length}건</span></h2><p class="sub">기록을 끈 브라우저(추적 거부 신호)이거나 기록 기능을 넣기 전의 대화입니다.</p><div class="chats">${unlinked.map((u) => `<div class="qa"><p class="q">${kst(u.at)} · ${esc(u.q)}</p><p class="a">${esc(u.a)}</p></div>`).join('')}</div>` : ''}
</main></body></html>`
}

async function main(): Promise<void> {
  const now = Date.now()
  const { events, chats } = await load(now - DAYS * 24 * 3600_000)
  // 채팅 로그는 소개 사이트 것뿐이다.
  const stats = buildStats(eventsOfSite(events, SITE), IS_HOME ? chats : [], { includeOwn: INCLUDE_OWN })
  const known = new Set(events.map((e) => e.sid))
  const unlinked = IS_HOME ? chats.filter((c) => !c.sid || !known.has(c.sid)) : []

  // 기록이 들어오는 사이트가 여럿이면 한눈에 — 다른 사이트는 --site 로 본다.
  const sites = siteTotals(events, { includeOwn: INCLUDE_OWN })
  if (sites.length > 1 || (sites.length === 1 && sites[0].site !== SITE)) {
    console.log('기록이 들어온 사이트 (방문자 · 방문 · 화면)')
    for (const x of sites) console.log(`  ${String(x.visitors).padStart(4)} · ${String(x.sessions).padStart(4)} · ${String(x.pageviews).padStart(5)}  ${x.site}${x.site === SITE ? '  ← 아래' : ''}`)
    console.log('')
  }

  console.log(textSummary(stats, unlinked.length))
  if (!flag('no-html')) {
    mkdirSync(OUT_DIR, { recursive: true })
    const file = IS_HOME ? `${OUT_DIR}/report.html` : `${OUT_DIR}/report-${SITE.replace(/[^a-z0-9.-]/g, '_')}.html`
    writeFileSync(file, html(stats, unlinked, now))
    console.log(`\n자세한 판: ${process.cwd()}/${file}`)
  }
}

main().then(
  () => process.exit(0),
  (err) => {
    console.error(err instanceof Error ? err.message : err)
    process.exit(1)
  },
)
