'use client'

import { forwardRef, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { ChatMessage } from './useChat'

interface MessageListProps {
  messages: ChatMessage[]
  loading: boolean
  onOpenInquiry: () => void
}

const MessageList = forwardRef<HTMLDivElement, MessageListProps>(function MessageList(
  { messages, loading, onOpenInquiry },
  ref,
) {
  const { t } = useTranslation()
  return (
    <div
      ref={ref}
      className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-3.5 py-4"
      style={{ background: 'var(--paper)', borderTop: '1px solid var(--surface-2)', borderBottom: '1px solid var(--surface-2)' }}
      role="log"
      aria-live="polite"
      // 글자 단위로 자라는 답을 조각조각 읽지 않게, 기다리는 동안은 바쁨으로 표시한다.
      aria-busy={loading}
    >
      {/* 말이 적을 땐 아래에 붙고, 많아지면 위로 스크롤된다(justify-end를 스크롤 상자에 바로 주면 위쪽이 잘린다). */}
      <div className="min-h-full flex flex-col justify-end gap-2.5">
        {/* 첫인사는 화면에만 있는 말 — 대화 기록(history)에는 들어가지 않는다. */}
        <Bubble side="ai">{t('chatGreeting')}</Bubble>
        {messages.map((m) => (
          <Bubble key={m.id} side={m.role === 'user' ? 'me' : 'ai'}>
            {m.text}
            {m.inquiry && <InquiryLink onClick={onOpenInquiry} />}
          </Bubble>
        ))}
        {loading && <TypingIndicator />}
      </div>
    </div>
  )
})

export default MessageList

function Bubble({ side, children }: { side: 'me' | 'ai'; children: React.ReactNode }): JSX.Element {
  const me = side === 'me'
  return (
    <div
      className={`text-[0.9375rem] leading-relaxed break-keep whitespace-pre-wrap overflow-wrap-anywhere max-w-[82%] px-3.5 py-2.5 ${
        me ? 'self-end rounded-[18px] rounded-br-[4px]' : 'self-start rounded-[18px] rounded-bl-[4px]'
      }`}
      style={
        me
          ? { background: 'var(--accent)', color: 'var(--accent-contrast)' }
          : { background: 'var(--surface)', color: 'var(--ink)', border: '1px solid var(--surface-2)' }
      }
    >
      {children}
    </div>
  )
}

// 기다리는 동안에만 마운트된다 — 점 개수는 마운트할 때마다 1부터 다시 센다.
function TypingIndicator(): JSX.Element {
  const { t } = useTranslation()
  const [dots, setDots] = useState(1)

  useEffect(() => {
    const id = window.setInterval(() => {
      setDots((d) => (d % 3) + 1)
    }, 500)
    return () => window.clearInterval(id)
  }, [])

  return (
    <div
      className="text-[0.9375rem] self-start px-3.5 py-2.5 rounded-[18px] rounded-bl-[4px]"
      style={{ background: 'var(--surface)', color: 'var(--muted)', border: '1px solid var(--surface-2)' }}
    >
      <span role="status">{t('typing')}</span>
      {/* 0.5초마다 바뀌는 점은 장식이다 — 읽기 프로그램이 반복해서 읽지 않게 감춘다. */}
      <span aria-hidden="true">{'.'.repeat(dots)}</span>
    </div>
  )
}

// 외주 이야기를 한 답 안쪽, 가는 줄 아래에 붙는 '문의 남기기'.
function InquiryLink({ onClick }: { onClick: () => void }): JSX.Element {
  const { t } = useTranslation()
  return (
    <button
      type="button"
      onClick={onClick}
      className="block w-full text-left mt-2.5 pt-2.5 font-semibold transition-opacity hover:opacity-80"
      style={{ borderTop: '1px solid var(--surface-2)', color: 'var(--accent)' }}
    >
      {t('inquiryOpen')} →
    </button>
  )
}
