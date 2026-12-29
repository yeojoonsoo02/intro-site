'use client'

import { useEffect, useState } from 'react'
import dynamic from 'next/dynamic'
import TopBarMenu from './TopBarMenu'
import ChatInviteBanner from './ChatInviteBanner'

const PromptBox = dynamic(() => import('@/features/prompt/PromptBox'), {
  ssr: false,
})

export default function TopBar(): JSX.Element {
  const [promptOpen, setPromptOpen] = useState(false)
  // 채팅을 어느 버튼으로 열었는지 — 방문 기록(chat_open)에 남긴다.
  const [promptSource, setPromptSource] = useState('menu')

  const openPrompt = (source: string): void => {
    setPromptSource(source)
    setPromptOpen(true)
  }
  const closePrompt = (): void => setPromptOpen(false)

  // 페이지 어디서든 챗을 열 수 있게 하는 통로. 챗 상태는 여기 지역 상태라
  // 다른 트리(랜딩 등)에서 직접 만질 수 없어 이벤트로 연결한다.
  useEffect(() => {
    const handler = (e: Event): void => {
      const detail = e instanceof CustomEvent ? (e.detail as { source?: string } | null) : null
      setPromptSource(detail?.source ?? 'cta')
      setPromptOpen(true)
    }
    window.addEventListener('open-prompt', handler)
    return () => window.removeEventListener('open-prompt', handler)
  }, [])

  return (
    <>
      <TopBarMenu onOpenPrompt={() => openPrompt('menu')} />
      <ChatInviteBanner hidden={promptOpen} onOpen={() => openPrompt('banner')} />
      <PromptBox open={promptOpen} source={promptSource} onClose={closePrompt} />
    </>
  )
}
