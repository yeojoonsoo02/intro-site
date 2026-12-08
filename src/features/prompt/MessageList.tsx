'use client'

import { forwardRef, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { ChatMessage } from './useChat'

interface MessageListProps {
  messages: ChatMessage[]
  loading: boolean
  onSuggestionClick: (text: string) => void
  onOpenInquiry: () => void
}

const MessageList = forwardRef<HTMLDivElement, MessageListProps>(function MessageList(
  { messages, loading, onSuggestionClick, onOpenInquiry },
  ref,
) {
  return (
    <div
      ref={ref}
      className="max-h-[min(15rem,32dvh)] sm:max-h-72 overflow-y-auto space-y-2 scroll-smooth overscroll-contain"
      role="log"
      aria-live="polite"
      // 글자 단위로 자라는 답을 조각조각 읽지 않게, 기다리는 동안은 바쁨으로 표시한다.
      aria-busy={loading}
    >
      {messages.length === 0 && !loading && (
        <SuggestionsPanel onPick={onSuggestionClick} />
      )}
      {messages.map((m) => (
        <div key={m.id}>
          <MessageBubble role={m.role} text={m.text} />
          {m.inquiry && <InquiryButton onClick={onOpenInquiry} />}
        </div>
      ))}
      {loading && <TypingIndicator />}
    </div>
  )
})

export default MessageList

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
      className="text-[0.9375rem] max-w-[85%] sm:max-w-[75%] mr-auto px-3.5 py-2 rounded-xl rounded-bl-sm"
      style={{ background: 'var(--surface-2)', color: 'var(--muted)' }}
    >
      <span role="status">{t('typing')}</span>
      {/* 0.5초마다 바뀌는 점은 장식이다 — 읽기 프로그램이 반복해서 읽지 않게 감춘다. */}
      <span aria-hidden="true">{'.'.repeat(dots)}</span>
    </div>
  )
}

function MessageBubble({ role, text }: { role: ChatMessage['role']; text: string }): JSX.Element {
  const isUser = role === 'user'
  const baseCls =
    'text-[0.9375rem] leading-relaxed break-keep whitespace-pre-wrap overflow-wrap-anywhere max-w-[85%] sm:max-w-[75%] px-3.5 py-2 rounded-xl'
  const sideCls = isUser ? 'ml-auto rounded-br-sm' : 'mr-auto rounded-bl-sm'
  const style = isUser
    ? { background: 'var(--accent)', color: 'var(--accent-contrast)' }
    : { background: 'var(--surface-2)', color: 'var(--ink)' }
  return (
    <div className={`${baseCls} ${sideCls}`} style={style}>
      {text}
    </div>
  )
}

function InquiryButton({ onClick }: { onClick: () => void }): JSX.Element {
  const { t } = useTranslation()
  return (
    <button
      type="button"
      onClick={onClick}
      className="mt-1.5 text-[0.875rem] px-3.5 py-1.5 rounded-full transition-opacity hover:opacity-80"
      style={{ background: 'var(--accent)', color: 'var(--accent-contrast)' }}
    >
      {t('inquiryOpen')}
    </button>
  )
}

function SuggestionsPanel({ onPick }: { onPick: (text: string) => void }): JSX.Element {
  const { t, i18n } = useTranslation()
  // 외주 문의 문구는 ko·en에만 있다. 다른 언어에서 영어 질문 하나만 섞여 보이지 않게 뺀다.
  const hasInquiryCopy = i18n.language === 'ko' || i18n.language === 'en'
  const suggestions = [
    t('suggestQ1', { defaultValue: '지금 어디야?' }),
    t('suggestQ2', { defaultValue: '취미가 뭐야?' }),
    t('suggestQ3', { defaultValue: '좋아하는 음식은?' }),
    t('suggestQ4', { defaultValue: '요즘 뭐 하고 지내?' }),
    ...(hasInquiryCopy ? [t('suggestQ5')] : []),
  ]
  return (
    <div className="py-3 space-y-2">
      <p className="text-center text-[0.875rem] mb-3" style={{ color: 'var(--muted)' }}>
        {t('typeYourPrompt')}
      </p>
      <div className="flex flex-wrap gap-1.5 justify-center">
        {suggestions.map((q) => (
          <button
            key={q}
            type="button"
            onClick={() => onPick(q)}
            className="text-[0.875rem] px-3.5 py-1.5 rounded-full transition-colors hover:opacity-70"
            style={{
              border: '1px solid var(--rule)',
              color: 'var(--ink-2)',
              background: 'var(--surface)',
            }}
          >
            {q}
          </button>
        ))}
      </div>
    </div>
  )
}
