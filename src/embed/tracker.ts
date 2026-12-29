// 다른 사이트에 넣는 방문 기록 스크립트. `npm run embed:build` 가 이 파일을 public/t.js 한 파일로 묶는다.
//
//   <script defer src="https://yeojoonsoo02.com/t.js"></script>
//
// 넣기만 하면 본 화면·머문 시간·스크롤·누른 것·화면 오류가 기록된다. 주소만 바뀌는 화면 이동(pushState)도 센다.
// 사이트가 직접 남기고 싶은 일은 window.visit('이름', { 값 }) 으로 남긴다(예: 가입 끝, 리포트 만듦).
// 기록은 이 스크립트를 받아 온 곳의 /api/track 으로 간다 — 어느 사이트 것인지는 서버가 요청의 Origin 으로 정한다.
import { configureTrack, track } from '../lib/track'
import { watchPage } from '../lib/pageWatch'
import type { EventValue } from '../lib/siteEvents'

interface VisitWindow extends Window {
  __visitTracker?: boolean
  visit?: (name: string, props?: Record<string, EventValue>) => void
}

const FALLBACK_HOME = 'https://yeojoonsoo02.com'

function start(): void {
  const w = window as VisitWindow
  // 스크립트를 두 번 넣어도 한 번만 돈다.
  if (w.__visitTracker) return
  w.__visitTracker = true

  const script = document.currentScript
  let home = FALLBACK_HOME
  try {
    if (script instanceof HTMLScriptElement && script.src) home = new URL(script.src).origin
  } catch {
    home = FALLBACK_HOME
  }
  configureTrack({ endpoint: `${home}/api/track` })

  const watcher = watchPage()
  let path: string | null = null
  const sync = (): void => {
    if (location.pathname === path) return
    path = location.pathname
    watcher.navigate(path)
  }

  // 주소만 바꾸는 화면 이동(React·Next·Vue 라우터)은 페이지를 새로 받지 않는다 — history 를 감싸서 알아챈다.
  for (const name of ['pushState', 'replaceState'] as const) {
    const original = history[name]
    history[name] = function patched(this: History, ...args: Parameters<History['pushState']>): void {
      original.apply(this, args)
      sync()
    }
  }
  window.addEventListener('popstate', sync)
  sync()

  w.visit = (name, props = {}) => {
    track('custom', { ...props, name: String(name).slice(0, 60) })
  }
}

start()
