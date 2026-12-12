// /about 「지금 하는 일(Now)」 칸을 만든다 — 하루 한 번 launchd(com.mhy.site-now)가 돌린다.
//
//   npm run now:update            → Firestore site_now/current 에 쓴다
//   npm run now:update -- --dry   → 쓰지 않고 결과만 출력
//
// 출처는 셋이다.
//   1. 공개 GitHub — yeojoonsoo02·chatgptkrguide 의 공개 저장소 중 지난 7일 커밋. 이미 공개된 글이다.
//   1-1. 비공개 GitHub(2026-12-12 사용자 지시: 비공개도 간단히 올리되 민감한 건 빼기) — 저장소 이름·주소·
//      커밋 제목은 한 글자도 내보내지 않는다. 아래 PRIVATE_PRODUCTS 에 미리 써 둔 공개 문장과 커밋 수만 나가고,
//      목록에 없는 저장소(고객 일·금융·개인 앱 등)는 "그 밖의 비공개 작업 N곳 · 커밋 M개"로 숫자만 합친다.
//      gh 로그인이 없으면 이 칸은 통째로 빠진다.
//   2. 이 맥의 작업 상황판 ~/.claude/control/board.md — 비공개 파일이다. 여기서는 원문을 한 글자도 옮기지
//      않는다. 아래 TOPICS 에 적어 둔 주제의 열쇠말이 지난 7일 칸에 몇 번 나왔는지만 세고, 화면에는
//      TOPICS 에 미리 써 둔 문장만 나간다. 고객·금액·개인 일정·비공개 프로젝트 이름은 TOPICS 에 넣지 않는다.
//      새 주제를 넣을 때도 "공개해도 되는 일반 문장"만 쓴다.
//
// 요약 모델은 쓰지 않는다(규칙 기반). 사이트는 10분 캐시로 이 문서를 읽으니 재배포는 필요 없다.

import { readFileSync, existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
import { initializeApp, cert } from 'firebase-admin/app'
import { getFirestore } from 'firebase-admin/firestore'

const DAYS = 7
const OWNERS = ['yeojoonsoo02', 'chatgptkrguide']
const BOARD = join(homedir(), '.claude/control/board.md')
const DRY = process.argv.includes('--dry')

// 상황판 열쇠말 → 공개 문장. 순서는 같은 횟수일 때의 우선순위.
// 2026-12-08 사용자 결정: 공개하는 주제는 이 둘뿐(시험·해커톤·발표·SNS·LocalDeck·책은 뺌). 늘리기 전에 묻는다.
const TOPICS = [
  {
    keys: /편집실|editdesk/,
    ko: '여행 영상을 롱폼·쇼츠로 자동 편집해 주는 내 도구 다듬기',
    en: 'Improving my own tool that auto-edits travel footage into long videos and shorts',
  },
  {
    keys: /핏체크|Fitto|졸작/,
    ko: '졸업작품 후보 — 내 몸에 맞는 옷 치수를 찾아 주는 서비스 실험',
    en: 'Capstone candidate: experimenting with a service that finds the right clothing size',
  },
]
const MAX_DOING = 5

// 비공개 저장소 중 이름을 밝혀도 되는 내 제품 → 공개 문장. 키는 소문자 full_name.
// 고객 일·외주·금융·소개팅·가족 사업 저장소는 넣지 않는다(숫자로만 합쳐진다). 넣기 전에 사용자에게 묻는다.
const PRIVATE_PRODUCTS = {
  'chatgptkrguide/floatingtodo': {
    ko: '할 일과 감사일기를 화면에 띄워 두는 내 데스크톱 앱',
    en: 'My desktop app that keeps to-dos and a gratitude journal on screen',
  },
  'chatgptkrguide/prehearsal-ai': {
    ko: '발표·면접을 미리 연습하는 AI 리허설 서비스',
    en: 'An AI rehearsal service for practicing talks and interviews',
  },
  'chatgptkrguide/ai-edu-platform': {
    ko: '강의와 실습을 AI로 만드는 교육 플랫폼',
    en: 'An education platform that builds lectures and hands-on labs with AI',
  },
  'chatgptkrguide/ai-english-friend': {
    ko: '바로 답장하지 않는 AI 영어 친구 앱',
    en: "An AI English pen-pal app that doesn't reply instantly",
  },
  'chatgptkrguide/localdeck': {
    ko: '단축키로 여는 맥 작업 패널 앱',
    en: 'A Mac panel app opened with a hotkey',
  },
}

// 커밋 제목 중 화면에 올리지 않을 것 — 금액·외주 조건 같은 이야기
const PRIVATE_SUBJECT = /가격|금액|견적|외주|매출|수입|고객|\d[\d,]*\s*(원|만원)|₩/
const NOTE_TYPES = /^(feat|fix|perf)(\(.+?\))?!?:\s*/

const since = new Date(Date.now() - DAYS * 86400_000)

// ── 상황판 ───────────────────────────────────────────

/** "## 12-08 6차" 같은 제목의 날짜. 연도가 없어 오늘 기준으로 붙인다. */
function headingDate(line, now) {
  const m = /(?:^|[^\d])(\d{2})-(\d{2})(?!\d)/.exec(line)
  if (!m) return null
  const d = new Date(now.getFullYear(), Number(m[1]) - 1, Number(m[2]))
  if (d.getTime() > now.getTime() + 2 * 86400_000) d.setFullYear(d.getFullYear() - 1)
  return d
}

function doingFromBoard() {
  if (!existsSync(BOARD)) return []
  const now = new Date()
  const counts = new Map()
  let inWindow = false
  for (const line of readFileSync(BOARD, 'utf8').split('\n')) {
    if (line.startsWith('## ')) {
      const d = headingDate(line, now)
      // 날짜 없는 칸(결정 대기·할 일 목록)은 세지 않는다
      inWindow = Boolean(d && d >= new Date(since.getFullYear(), since.getMonth(), since.getDate()))
      continue
    }
    if (!inWindow) continue
    TOPICS.forEach((topic, i) => {
      if (topic.keys.test(line)) counts.set(i, (counts.get(i) ?? 0) + 1)
    })
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0] - b[0])
    .slice(0, MAX_DOING)
    .map(([i]) => TOPICS[i])
}

// ── 공개 GitHub ──────────────────────────────────────

function gh(path) {
  // gh 가 있으면 로그인 토큰으로(한도 넉넉), 없으면 익명 API. 둘 다 공개 저장소만 본다.
  try {
    return JSON.parse(execFileSync('gh', ['api', path], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }))
  } catch {
    return null
  }
}

async function getJson(path) {
  const viaGh = gh(path)
  if (viaGh) return viaGh
  const res = await fetch(`https://api.github.com/${path}`, {
    headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'intro-site-now' },
    signal: AbortSignal.timeout(15_000),
  })
  if (!res.ok) throw new Error(`GitHub ${res.status} ${path}`)
  return res.json()
}

const hasHangul = (s) => /[가-힣]/.test(s)

async function shippedFromGitHub() {
  const out = []
  for (const owner of OWNERS) {
    const repos = await getJson(`users/${owner}/repos?type=owner&sort=pushed&per_page=30`)
    for (const repo of repos) {
      if (repo.private || repo.fork || new Date(repo.pushed_at) < since) continue
      const seen = new Map()
      for (const author of OWNERS) {
        const commits = await getJson(
          `repos/${repo.full_name}/commits?since=${since.toISOString()}&author=${author}&per_page=100`,
        )
        for (const c of commits) seen.set(c.sha, c.commit.message.split('\n')[0].trim())
      }
      if (seen.size === 0) continue
      const subjects = [...seen.values()].filter((s) => !/^Merge /.test(s))
      const notes = subjects
        .filter((s) => NOTE_TYPES.test(s) && !PRIVATE_SUBJECT.test(s))
        .map((s) => s.replace(NOTE_TYPES, ''))
      out.push({
        repo: repo.name,
        url: repo.html_url,
        commits: seen.size,
        ko: notes.slice(0, 3),
        // 영어판에는 한국어 제목을 그대로 내지 않는다. 영어 제목이 없으면 저장소 설명으로 대신한다.
        en: notes.filter((s) => !hasHangul(s)).slice(0, 3),
        about: repo.description && !hasHangul(repo.description) ? repo.description : '',
      })
    }
  }
  return out.sort((a, b) => b.commits - a.commits)
}

// ── 비공개 GitHub ────────────────────────────────────

async function privateFromGitHub() {
  // 비공개 저장소는 로그인한 gh 로만 보인다. 없으면 칸을 빼고 넘어간다.
  const repos = gh('user/repos?visibility=private&affiliation=owner,organization_member&sort=pushed&per_page=100')
  if (!Array.isArray(repos)) return null
  const items = []
  let otherRepos = 0
  let otherCommits = 0
  for (const repo of repos) {
    if (!repo.private || repo.fork || new Date(repo.pushed_at) < since) continue
    const shas = new Set()
    for (const author of OWNERS) {
      const commits = gh(`repos/${repo.full_name}/commits?since=${since.toISOString()}&author=${author}&per_page=100`)
      if (Array.isArray(commits)) for (const c of commits) shas.add(c.sha)
    }
    if (shas.size === 0) continue
    const product = PRIVATE_PRODUCTS[repo.full_name.toLowerCase()]
    if (product) items.push({ ...product, commits: shas.size })
    else {
      otherRepos += 1
      otherCommits += shas.size
    }
  }
  items.sort((a, b) => b.commits - a.commits)
  return { items, otherRepos, otherCommits }
}

// ── 저장 ─────────────────────────────────────────────

const doing = doingFromBoard()
const shipped = await shippedFromGitHub()
const priv = await privateFromGitHub()
const privateFor = (lang) =>
  priv && {
    items: priv.items.map((it) => ({ text: it[lang], commits: it.commits })),
    otherRepos: priv.otherRepos,
    otherCommits: priv.otherCommits,
  }
const doc = {
  updatedAt: new Date().toISOString(),
  since: since.toISOString(),
  ko: {
    doing: doing.map((t) => t.ko),
    shipped: shipped.map(({ repo, url, commits, ko }) => ({ repo, url, commits, notes: ko })),
    private: privateFor('ko'),
  },
  en: {
    doing: doing.map((t) => t.en),
    shipped: shipped.map(({ repo, url, commits, en, about }) => ({
      repo,
      url,
      commits,
      notes: en.length ? en : about ? [about] : [],
    })),
    private: privateFor('en'),
  },
}

if (DRY) {
  console.log(JSON.stringify(doc, null, 2))
} else {
  const key = process.env.FIREBASE_SERVICE_ACCOUNT_KEY
  if (!key) throw new Error('FIREBASE_SERVICE_ACCOUNT_KEY 미설정')
  const db = getFirestore(initializeApp({ credential: cert(JSON.parse(key)) }))
  await db.collection('site_now').doc('current').set(doc)
  console.log(`[now] ${doc.updatedAt} 진행 중 ${doing.length} · 공개 저장소 ${shipped.length} · 비공개 ${priv ? priv.items.length + priv.otherRepos : '건너뜀'}`)
}
