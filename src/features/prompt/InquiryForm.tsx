'use client'

import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import type { InquiryPrefill } from './inquiryPrefill'
import { track } from '@/lib/track'
import { INQUIRY_BUDGETS, INQUIRY_PRODUCTS, type InquiryBudget, type InquiryProduct } from './inquiryOptions'

// 외주 문의 폼. 챗봇이 외주 이야기를 하면 말풍선 아래 버튼으로 열린다(PromptBox).
// 보낸 내용은 /api/inquiry 가 Firestore 에 저장하고 카톡으로 알린다.


const MESSAGE_MAX = 1000

interface InquiryFormProps {
  onClose: () => void
  /** 대화에서 이미 말한 내용(inquiryPrefill.ts). 폼을 열 때 한 번만 쓴다 — 이후는 방문자가 고친 값이 우선. */
  prefill?: InquiryPrefill
}

type Status = 'idle' | 'sending' | 'sent' | 'error' | 'limited'

export default function InquiryForm({ onClose, prefill }: InquiryFormProps): JSX.Element {
  const { t, i18n } = useTranslation()
  const [product, setProduct] = useState<InquiryProduct>('landing')
  const [budget, setBudget] = useState<InquiryBudget>(prefill?.budget ?? 'undecided')
  const [name, setName] = useState('')
  const [contact, setContact] = useState('')
  const [message, setMessage] = useState(prefill?.message ?? '')
  const [schedule, setSchedule] = useState('')
  const [agree, setAgree] = useState(false)
  // 사람 눈에는 안 보이는 칸. 봇이 채우면 서버가 조용히 버린다.
  const [website, setWebsite] = useState('')
  const [status, setStatus] = useState<Status>('idle')

  // '문의 남기기' 버튼은 폼이 열리며 사라진다 — 포커스를 제목으로 옮겨 읽기 시작점을 준다.
  const titleRef = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    titleRef.current?.focus()
  }, [])

  const canSend = contact.trim().length >= 3 && message.trim().length >= 5 && agree && status !== 'sending'

  async function submit(e: FormEvent): Promise<void> {
    e.preventDefault()
    if (!canSend) return
    setStatus('sending')
    try {
      const res = await fetch('/api/inquiry', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          product,
          budget,
          name,
          contact,
          message,
          schedule,
          agree,
          website,
          lang: i18n.language,
        }),
      })
      // 방문 기록에는 보냈는지와 고른 상품·예산 구간만 남긴다(이름·연락처·내용은 넣지 않는다).
      track('inquiry_submit', { ok: res.ok, status: res.status, product, budget })
      if (res.status === 429) {
        setStatus('limited')
        return
      }
      setStatus(res.ok ? 'sent' : 'error')
    } catch {
      track('inquiry_submit', { ok: false, status: 0 })
      setStatus('error')
    }
  }

  if (status === 'sent') {
    return (
      <div className="py-4 space-y-3 text-center" role="status">
        <p className="text-[0.9375rem]" style={{ color: 'var(--ink)' }}>
          {t('inquirySent')}
        </p>
        <button type="button" onClick={onClose} className="text-[0.875rem] underline" style={{ color: 'var(--accent)' }}>
          {t('inquiryBackToChat')}
        </button>
      </div>
    )
  }

  const fieldCls = 'w-full text-[0.9375rem] px-3 py-2 rounded-md'
  const fieldStyle = { border: '1px solid var(--field-rule)', background: 'var(--surface)', color: 'var(--ink)' }
  const labelCls = 'block text-[0.8125rem] mb-1'
  const labelStyle = { color: 'var(--ink-2)' }

  return (
    <form onSubmit={submit} className="space-y-3" aria-labelledby="inquiry-title">
      <div className="flex items-baseline justify-between gap-2">
        <h2 id="inquiry-title" ref={titleRef} tabIndex={-1} className="text-[1rem] font-semibold outline-none" style={{ color: 'var(--ink)' }}>
          {t('inquiryTitle')}
        </h2>
        <button type="button" onClick={onClose} className="text-[0.8125rem]" style={{ color: 'var(--muted)' }}>
          {t('inquiryBackToChat')}
        </button>
      </div>
      <p className="text-[0.8125rem]" style={{ color: 'var(--muted)' }}>
        {t('inquiryIntro')}
        {prefill?.message ? ` ${t('inquiryPrefilled')}` : ''}
      </p>

      <fieldset>
        <legend className={labelCls} style={labelStyle}>
          {t('inquiryProduct')}
        </legend>
        <div className="space-y-1.5">
          {INQUIRY_PRODUCTS.map((p) => (
            <label
              key={p}
              className="flex items-start gap-2 px-3 py-2 rounded-md cursor-pointer text-[0.875rem]"
              style={{
                border: `1px solid ${product === p ? 'var(--accent)' : 'var(--rule)'}`,
                color: 'var(--ink)',
              }}
            >
              <input
                type="radio"
                name="product"
                value={p}
                checked={product === p}
                onChange={() => setProduct(p)}
                className="mt-1"
              />
              <span>
                {t(`inquiryProduct_${p}`)}
                <span className="block text-[0.8125rem]" style={{ color: 'var(--muted)' }}>
                  {t(`inquiryProductNote_${p}`)}
                </span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <div>
        <label htmlFor="inq-message" className={labelCls} style={labelStyle}>
          {t('inquiryMessage')} *
        </label>
        <textarea
          id="inq-message"
          required
          aria-required="true"
          rows={4}
          maxLength={MESSAGE_MAX}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder={t('inquiryMessagePlaceholder')}
          className={fieldCls}
          style={fieldStyle}
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="inq-budget" className={labelCls} style={labelStyle}>
            {t('inquiryBudget')}
          </label>
          <select
            id="inq-budget"
            value={budget}
            onChange={(e) => setBudget(e.target.value as InquiryBudget)}
            className={fieldCls}
            style={fieldStyle}
          >
            {INQUIRY_BUDGETS.map((b) => (
              <option key={b} value={b}>
                {t(`inquiryBudget_${b}`)}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="inq-schedule" className={labelCls} style={labelStyle}>
            {t('inquirySchedule')}
          </label>
          <input
            id="inq-schedule"
            maxLength={60}
            value={schedule}
            onChange={(e) => setSchedule(e.target.value)}
            placeholder={t('inquirySchedulePlaceholder')}
            className={fieldCls}
            style={fieldStyle}
          />
        </div>
        <div>
          <label htmlFor="inq-name" className={labelCls} style={labelStyle}>
            {t('inquiryName')}
          </label>
          <input
            id="inq-name"
            maxLength={60}
            autoComplete="name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className={fieldCls}
            style={fieldStyle}
          />
        </div>
        <div>
          <label htmlFor="inq-contact" className={labelCls} style={labelStyle}>
            {t('inquiryContact')} *
          </label>
          <input
            id="inq-contact"
            required
            aria-required="true"
            maxLength={120}
            value={contact}
            onChange={(e) => setContact(e.target.value)}
            placeholder={t('inquiryContactPlaceholder')}
            className={fieldCls}
            style={fieldStyle}
          />
        </div>
      </div>

      <div aria-hidden="true" className="hidden">
        <label>
          website
          <input tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} />
        </label>
      </div>

      <label className="flex items-start gap-2 text-[0.8125rem]" style={{ color: 'var(--ink-2)' }}>
        <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-0.5" />
        <span>{t('inquiryAgree')}</span>
      </label>

      {status === 'error' && (
        <p className="text-[0.8125rem]" role="alert" style={{ color: 'var(--accent)' }}>
          {t('inquiryError')}
        </p>
      )}
      {status === 'limited' && (
        <p className="text-[0.8125rem]" role="alert" style={{ color: 'var(--accent)' }}>
          {t('inquiryLimited')}
        </p>
      )}

      <button
        type="submit"
        disabled={!canSend}
        className="w-full text-[0.9375rem] py-2.5 rounded-md transition-opacity disabled:opacity-40"
        style={{ background: 'var(--accent)', color: 'var(--accent-contrast)' }}
      >
        {status === 'sending' ? t('inquirySending') : t('inquirySubmit')}
      </button>
    </form>
  )
}
