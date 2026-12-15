'use client'

import { useEffect, useRef, useState } from 'react'
import Image from 'next/image'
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
  // 외주 문의 폼이 열려 있는 동안은 대화 대신 폼을 보여 준다.
  const [inquiryOpen, setInquiryOpen] = useState(false)
  const listRef = useRef<HTMLDivElement | null>(null)
  const inputRef = useRef<HTMLInputElement | null>(null)
  const panelRef = useRef<HTMLDivElement | null>(null)

  // 닫힌 패널은 화면 밖으로 밀려 있을 뿐 DOM에 남아 있어, 입력창과 버튼이 Tab으로 포커스됐다.
  useEffect(() => {
    if (panelRef.current) panelRef.current.inert = !open
  }, [open])

  // 닫으면 열기 전에 있던 자리(메뉴 버튼·본문의 버튼)로 포커스를 돌려준다. 안 그러면 Esc 뒤 포커스가 사라진다.
  const openerRef = useRef<HTMLElement | null>(null)
  useEffect(() => {
    if (open) {
      const el = document.activeElement
      openerRef.current = el instanceof HTMLElement && el !== document.body ? el : null
      return
    }
    const opener = openerRef.current
    openerRef.current = null
    // 사용자가 이미 다른 곳을 눌러 포커스를 옮겼으면 건드리지 않는다.
    const active = document.activeElement
    const lost = !active || active === document.body || Boolean(panelRef.current?.contains(active))
    if (opener?.isConnected && lost) opener.focus()
  }, [open])

  // 답을 기다리는 동안 입력창이 잠기면 포커스가 떨어진다 — 답이 끝나면 다시 입력창으로.
  const wasLoading = useRef(false)
  useEffect(() => {
    if (wasLoading.current && !loading && open && !inquiryOpen) inputRef.current?.focus()
    wasLoading.current = loading
  }, [loading, open, inquiryOpen])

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
    if (!listRef.current) return
    listRef.current.scrollTop = listRef.current.scrollHeight
  }, [messages, open, loading])

  useEffect(() => {
    if (!open) return
    const id = window.setTimeout(() => inputRef.current?.focus(), 300)
    return () => window.clearTimeout(id)
  }, [open])

  return (
    <div
      ref={panelRef}
      // 페이지 위에 겹쳐 뜨지만 뒤쪽을 막지 않는 패널이라 aria-modal 은 주지 않는다.
      role="dialog"
      aria-label={t('prompt')}
      // 폰: 아래에서 올라오는 판(화면의 88%). PC: 오른쪽 아래 작은 창 — 읽던 페이지를 덮지 않는다.
      // 높이를 dvh로 잡고 안쪽을 flex로 나눠, 키보드가 떠서 높이가 줄면 대화 칸만 줄고 머리말·입력창은 남는다.
      // 닫힌 패널은 화면 아래로 밀어 둘 뿐이라 전체 페이지 캡처·바닥 당김(오버스크롤)에서 펼쳐진 채로 보였다 → 미끄러져 내려간 뒤 숨긴다.
      className={`fixed z-40 flex flex-col overflow-hidden inset-x-0 bottom-0 h-[min(88dvh,46rem)] rounded-t-[20px] sm:inset-x-auto sm:right-6 sm:bottom-6 sm:w-[23.5rem] sm:h-[min(37.5rem,calc(100dvh-3rem))] sm:rounded-2xl transition-[transform,opacity,visibility] duration-300 ${
        open
          ? 'translate-y-0 opacity-100 visible'
          : 'translate-y-full sm:translate-y-4 sm:opacity-0 pointer-events-none invisible'
      }`}
      style={{
        background: 'var(--surface)',
        boxShadow: '0 -8px 30px rgb(0 0 0 / 0.12), 0 12px 40px rgb(0 0 0 / 0.12)',
      }}
    >
      <Header onClose={onClose} />

      {inquiryOpen ? (
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 py-3" style={{ borderTop: '1px solid var(--surface-2)' }}>
          <InquiryForm onClose={() => setInquiryOpen(false)} prefill={buildInquiryPrefill(messages)} />
        </div>
      ) : (
        <MessageList
          ref={listRef}
          messages={messages}
          // 첫 글자가 도착하면 답변 말풍선이 자라기 시작하므로 "입력 중" 표시는 거둔다.
          loading={loading && !streaming}
          onOpenInquiry={() => setInquiryOpen(true)}
        />
      )}

      {!inquiryOpen && (
        <div className="shrink-0" style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}>
          {!limitExhausted && !loading && (
            <Suggestions asked={messages.filter((m) => m.role === 'user').map((m) => m.text)} onPick={send} />
          )}
          {limitExhausted && (
            <p className="text-[0.8125rem] text-center px-4 pt-2.5" style={{ color: 'var(--muted)' }}>
              {t('noQuestionsLeft')}
            </p>
          )}
          <div className="px-3.5 pt-2">
            <PromptInput
              ref={inputRef}
              maxChars={maxChars}
              disabled={loading}
              limitExhausted={limitExhausted}
              remaining={remaining}
              onSend={send}
            />
          </div>
          <p className="text-[0.8125rem] text-center px-4 pt-1.5" style={{ color: 'var(--muted)' }}>
            {t('aiShort')}
            {!user && (
              <>
                {' · '}
                <button
                  type="button"
                  onClick={() => login()}
                  className="underline underline-offset-2 hover:opacity-80"
                  style={{ color: 'var(--ink-2)' }}
                >
                  {t('loginForMore')}
                </button>
              </>
            )}
          </p>
        </div>
      )}
    </div>
  )
}

function Header({ onClose }: { onClose: () => void }): JSX.Element {
  const { t } = useTranslation()
  return (
    <div className="shrink-0 flex items-center gap-3 pl-4 pr-2 py-2.5">
      <span className="relative shrink-0">
        <Image
          src="/profile.jpg"
          alt=""
          width={40}
          height={40}
          className="w-10 h-10 rounded-full object-cover"
          style={{ border: '1px solid var(--rule)' }}
        />
        <span
          aria-hidden="true"
          className="absolute right-0 bottom-0 w-2.5 h-2.5 rounded-full"
          style={{ background: '#2f9e5b', boxShadow: '0 0 0 2px var(--surface)' }}
        />
      </span>
      <div className="flex-1 min-w-0">
        <p className="text-[1.0625rem] font-bold leading-tight" style={{ color: 'var(--ink)' }}>
          {t('chatName')}
        </p>
        <p className="text-[0.8125rem]" style={{ color: 'var(--muted)' }}>
          {t('chatStatus')}
        </p>
      </div>
      <button
        type="button"
        onClick={onClose}
        aria-label={t('close')}
        className="w-11 h-11 flex items-center justify-center rounded-full transition-colors hover:opacity-70"
        style={{ color: 'var(--muted)' }}
      >
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      </button>
    </div>
  )
}

// 입력창 바로 위, 옆으로 미는 질문 줄. 이미 물어본 건 뺀다.
function Suggestions({ asked, onPick }: { asked: string[]; onPick: (text: string) => void }): JSX.Element | null {
  const { t, i18n } = useTranslation()
  // 외주 문의 문구는 ko·en에만 있다. 다른 언어에서 영어 질문 하나만 섞여 보이지 않게 뺀다.
  const hasInquiryCopy = i18n.language === 'ko' || i18n.language === 'en'
  const list = [
    t('suggestQ1'),
    t('suggestQ4'),
    ...(hasInquiryCopy ? [t('suggestQ5')] : []),
    t('suggestQ2'),
    t('suggestQ3'),
  ].filter((q) => !asked.includes(q))
  if (list.length === 0) return null
  return (
    <div className="flex gap-2 overflow-x-auto px-3.5 pt-2.5 pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {list.map((q) => (
        <button
          key={q}
          type="button"
          onClick={() => onPick(q)}
          className="shrink-0 text-[0.875rem] px-3.5 py-2 rounded-full transition-opacity hover:opacity-75 whitespace-nowrap"
          style={{ background: 'var(--surface-2)', color: 'var(--ink-2)' }}
        >
          {q}
        </button>
      ))}
    </div>
  )
}
