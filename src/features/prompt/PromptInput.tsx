'use client'

import { forwardRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

interface PromptInputProps {
  maxChars: number
  disabled: boolean
  limitExhausted: boolean
  /** 남은 질문 수. 모르면 null — 그땐 표시하지 않는다. */
  remaining: number | null
  onSend: (text: string) => void
}

const PromptInput = forwardRef<HTMLInputElement, PromptInputProps>(function PromptInput(
  { maxChars, disabled, limitExhausted, remaining, onSend },
  ref,
) {
  const { t } = useTranslation()
  const [text, setText] = useState('')
  const canSend = text.trim().length > 0 && !disabled && !limitExhausted

  const handleSend = (): void => {
    if (!canSend) return
    onSend(text)
    setText('')
  }

  // 적는 중엔 글자 수, 아니면 남은 질문 수를 입력창 안 오른쪽에 둔다.
  const meta =
    text.length > 0
      ? { label: `${text.length}/${maxChars}`, color: text.length >= maxChars ? 'var(--danger)' : 'var(--muted)' }
      : remaining !== null && !limitExhausted
        ? { label: t('remainingShort', { count: remaining }), color: 'var(--muted)' }
        : null

  return (
    <div
      className="flex items-center gap-1.5 rounded-full pl-4 pr-1 py-0.5 transition-colors focus-within:[border-color:var(--accent)] focus-within:[box-shadow:0_0_0_1px_var(--accent)]"
      style={{ border: '1px solid var(--field-rule)', background: 'var(--surface)' }}
    >
      <input
        ref={ref}
        type="text"
        value={text}
        disabled={disabled || limitExhausted}
        onChange={(e) => setText(e.target.value.slice(0, maxChars))}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.nativeEvent.isComposing) handleSend()
        }}
        placeholder={limitExhausted ? t('noQuestionsLeft') : t('typeYourPrompt')}
        aria-label={t('typeYourPrompt')}
        // 전역 input 규칙(테두리·안쪽 여백·초점 윤곽)을 지운다 — 테두리와 초점 표시는 바깥 알약이 맡는다.
        className="flex-1 min-w-0 h-11 disabled:opacity-50"
        style={{ color: 'var(--ink)', fontSize: '16px', border: 0, padding: 0, borderRadius: 0, background: 'transparent', outline: 'none', minHeight: 0 }}
      />
      {meta && (
        <span className="meta shrink-0" style={{ color: meta.color }}>
          {meta.label}
        </span>
      )}
      <button
        type="button"
        onClick={handleSend}
        disabled={!canSend}
        aria-label={t('send')}
        className="shrink-0 w-10 h-10 rounded-full flex items-center justify-center transition-opacity disabled:opacity-30"
        style={{ background: 'var(--accent)', color: 'var(--accent-contrast)' }}
      >
        <svg width="16" height="16" viewBox="0 0 18 18" fill="none" aria-hidden="true">
          <path d="M9 15V3M4 8l5-5 5 5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
    </div>
  )
})

export default PromptInput
