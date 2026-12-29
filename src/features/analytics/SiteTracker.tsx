'use client'

import { useEffect, useRef } from 'react'
import { usePathname } from 'next/navigation'
import { watchPage, zoneOf, type PageWatcher } from '@/lib/pageWatch'

// 화면에 보이는 것은 없다. 모든 페이지에서 본 화면·머문 시간·스크롤·누른 것을 기록한다.
// 재는 일은 lib/pageWatch.ts 가 하고(다른 사이트용 스크립트와 같이 쓴다), 여기서는 화면이 바뀐 것만 알려 준다.
// RootShell 에 한 번 놓는다.

/** 이 사이트의 자리 이름 — 대화 상자는 채팅, 메뉴는 따로 센다. */
function siteZone(el: Element): string {
  const marked = el.closest<HTMLElement>('[data-zone]')
  if (marked?.dataset.zone) return marked.dataset.zone
  if (el.closest('[role="dialog"]')) return 'chat'
  if (el.closest('#site-menu, [aria-controls="site-menu"]')) return 'menu'
  const zone = zoneOf(el)
  return zone === 'header' ? 'page' : zone
}

export default function SiteTracker(): null {
  const pathname = usePathname()
  const watcher = useRef<PageWatcher | null>(null)

  useEffect(() => {
    const w = watchPage({ zoneOf: siteZone })
    watcher.current = w
    return () => {
      w.stop()
      watcher.current = null
    }
  }, [])

  // 화면이 바뀔 때마다: 앞 화면의 머문 시간을 남기고 새 화면을 시작한다.
  useEffect(() => {
    watcher.current?.navigate(pathname)
  }, [pathname])

  return null
}
