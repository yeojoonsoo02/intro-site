'use client'

import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useAuth } from '@/lib/AuthProvider'
import { useChat } from './useChat'
import MessageList from './MessageList'
import PromptInput from './PromptInput'
import InquiryForm from './InquiryForm'
import { buildInquiryPrefill } from './inquiryPrefill'

const MAX_CHARS_GUEST = 200
const MAX_CHARS_USER = 500

interface PromptBoxProps {
  open: boolean
  onClose: () => void
}

export default function PromptBox({ open, onClose }: PromptBoxProps): JSX.Element {
  const { t } = useTranslation()
  const { user, login } = useAuth()
  const { messages, loading, streaming, remaining, limitExhausted, send } = useChat()
  const [collapsed, setCollapsed] = useState(false)
  // 외주 문의 폼이 열려 있는 동안은 대화 대신 폼을 보여 준다.
  const [inquiryOpen, setInquiryOpen] = useState(false)
  const listRef = useRef<HTMLDivElement | null>(null)
  const inputRef = useRef<HTMLInputElement | null>(null)
  const panelRef = useRef<HTMLDivElement | null>(null)

  // 닫힌 패널은 화면 밖으로 밀려 있을 뿐 DOM에 남아 있어, 입력창과 버튼이 Tab으로 포커스됐다.
  useEffect(() => {
    if (panelRef.current) panelRef.current.inert = !open
  }, [open])

  useEffect(() => {
    if (!open) return
    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [open, onClose])

  const maxChars = user ? MAX_CHARS_USER : MAX_CHARS_GUEST

  useEffect(() => {
    if (collapsed || !listRef.current) return
    listRef.current.scrollTop = listRef.current.scrollHeight
  }, [messages, collapsed, open])

  useEffect(() => {
    if (!open) return
    const id = window.setTimeout(() => inputRef.current?.focus(), 300)
    return () => window.clearTimeout(id)
  }, [open])

  return (
    <div
      ref={panelRef}
      // 키보드가 뜨면 가용 높이가 ~300px로 줄어 헤더(닫기 버튼)가 화면 밖으로 밀렸다.
      // 뷰포트 기준 상한 + 스크롤로 항상 닫을 수 있게 한다.
      // 닫힌 패널은 화면 아래로 밀어 둘 뿐이라 전체 페이지 캡처·바닥 당김(오버스크롤)에서 펼쳐진 채로 보였다 → 미끄러져 내려간 뒤 숨긴다.
      className={`fixed bottom-0 left-0 w-full max-h-[85dvh] overflow-y-auto overscroll-contain backdrop-blur-md border-t p-3 transition-[transform,visibility] duration-300 z-40 ${
        open ? 'translate-y-0 visible' : 'translate-y-full pointer-events-none invisible'
      }`}
      style={{
        background: 'color-mix(in srgb, var(--surface) 92%, transparent)',
        borderColor: 'var(--rule)',
        paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))',
      }}
    >
      <div className="max-w-xl mx-auto flex flex-col gap-3">
        <Header
          collapsed={collapsed}
          onToggleCollapsed={() => setCollapsed((v) => !v)}
          onClose={onClose}
        />

        {inquiryOpen && <InquiryForm onClose={() => setInquiryOpen(false)} prefill={buildInquiryPrefill(messages)} />}

        {!collapsed && !inquiryOpen && (
          <MessageList
            ref={listRef}
            messages={messages}
            // 첫 글자가 도착하면 답변 말풍선이 자라기 시작하므로 "입력 중" 표시는 거둔다.
            loading={loading && !streaming}
            onSuggestionClick={send}
            onOpenInquiry={() => setInquiryOpen(true)}
          />
        )}

        {limitExhausted && (
          <p className="text-xs text-center py-1" style={{ color: 'var(--muted)' }}>
            {t('noQuestionsLeft')}
          </p>
        )}

        {!inquiryOpen && (
        <PromptInput
          ref={inputRef}
          maxChars={maxChars}
          disabled={loading}
          limitExhausted={limitExhausted}
          onSend={send}
        />
        )}

        <Footer
          showLogin={!user}
          onLogin={() => login()}
          remaining={remaining}
          limitExhausted={limitExhausted}
        />
      </div>
    </div>
  )
}

interface HeaderProps {
  collapsed: boolean
  onToggleCollapsed: () => void
  onClose: () => void
}

function Header({ collapsed, onToggleCollapsed, onClose }: HeaderProps): JSX.Element {
  const { t } = useTranslation()
  return (
    <div className="flex justify-between items-center">
      <button
        type="button"
        aria-label={collapsed ? t('showConversation') : t('hideConversation')}
        onClick={onToggleCollapsed}
        className="text-[0.8125rem] px-3 py-2 transition-colors"
        style={{
          border: '1px solid var(--rule)',
          color: 'var(--ink-2)',
          borderRadius: 'var(--r-md)',
        }}
      >
        {collapsed ? t('showConversation') : t('hideConversation')}
      </button>
      <button
        type="button"
        onClick={onClose}
        aria-label={t('close')}
        className="w-9 h-9 flex items-center justify-center rounded-full transition-colors hover:opacity-70"
        style={{ color: 'var(--muted)' }}
      >
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      </button>
    </div>
  )
}

interface FooterProps {
  showLogin: boolean
  onLogin: () => void
  remaining: number | null
  limitExhausted: boolean
}

function Footer({ showLogin, onLogin, remaining, limitExhausted }: FooterProps): JSX.Element {
  const { t } = useTranslation()
  return (
    <div className="flex flex-col-reverse gap-1.5 sm:flex-row sm:justify-between sm:items-center">
      {/* 10.4px에 opacity까지 겹쳐 실효 대비가 3:1 아래였다 */}
      <p className="text-[0.8125rem]" style={{ color: 'var(--muted)' }}>
        {t('aiDisclaimer')}
      </p>
      <div className="flex items-center gap-2 shrink-0">
        {showLogin && (
          <button
            type="button"
            onClick={onLogin}
            className="text-[0.8125rem] px-2.5 py-1 transition-colors hover:opacity-80"
            style={{
              color: 'var(--accent)',
              border: '1px solid color-mix(in srgb, var(--accent) 35%, transparent)',
              borderRadius: 'var(--r-md)',
            }}
          >
            {t('loginForMore')}
          </button>
        )}
        {remaining !== null && !limitExhausted && (
          <p className="meta">
            {t('remaining', { count: remaining })}
          </p>
        )}
      </div>
    </div>
  )
}
