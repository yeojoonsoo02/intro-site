import { NextRequest, NextResponse, after } from 'next/server'
import { getClientIp } from '@/lib/clientIp'
import { checkRateLimit } from '@/lib/rateLimit'
import { adminDb, FieldValue, Timestamp } from '@/lib/firebaseAdmin'
import { notifyInquiry } from '@/lib/kakao-notify'
import { isBot } from '../gemini/security'
import { INQUIRY_BUDGETS, INQUIRY_PRODUCTS, type InquiryBudget, type InquiryProduct } from '@/features/prompt/inquiryOptions'
import { isLang } from '@/lib/site'

// 챗봇의 외주 문의 폼(features/prompt/InquiryForm.tsx)이 보내는 곳.
// Firestore `inquiries`에 저장하고(클라이언트 접근은 firestore.rules 기본 차단) 카톡으로 알린다.

// 같은 IP에서 한 시간에 몇 건까지 받을지. 사람이 다시 보낼 일은 드물고, 스팸은 여기서 끊는다.
const MAX_PER_HOUR = 3
// 폼에 적은 약속("1년 뒤 지웁니다")과 같은 값. `inquiries`에 expireAt TTL 정책을 켜 두면 Firestore가 지운다.
const RETENTION_MS = 365 * 24 * 60 * 60 * 1000

const PRODUCT_LABEL: Record<InquiryProduct, string> = {
  landing: '랜딩·소개 웹사이트',
  other: '기타·잘 모름',
}
const BUDGET_LABEL: Record<InquiryBudget, string> = {
  undecided: '정하지 않음',
  under30: '30만 원 이하',
  '30to80': '30~80만 원',
  '80to150': '80~150만 원',
  over150: '150만 원 이상',
}

const str = (v: unknown, max: number): string => (typeof v === 'string' ? v.trim().slice(0, max) : '')

function pick<T extends string>(v: unknown, allowed: readonly T[], fallback: T): T {
  return typeof v === 'string' && (allowed as readonly string[]).includes(v) ? (v as T) : fallback
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  if (isBot(req)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  const body: unknown = await req.json().catch(() => null)
  if (!body || typeof body !== 'object') {
    return NextResponse.json({ error: 'Invalid request body' }, { status: 400 })
  }
  const b = body as Record<string, unknown>

  // 사람 눈에 안 보이는 칸을 채웠으면 봇이다. 성공처럼 답해 다시 시도하지 않게 한다.
  if (str(b.website, 200)) {
    return NextResponse.json({ ok: true })
  }

  const contact = str(b.contact, 120)
  const message = str(b.message, 1000)
  if (contact.length < 3 || message.length < 5 || b.agree !== true) {
    return NextResponse.json({ error: 'Missing fields' }, { status: 400 })
  }
  const product = pick(b.product, INQUIRY_PRODUCTS, 'other')
  const budget = pick(b.budget, INQUIRY_BUDGETS, 'undecided')
  const name = str(b.name, 60)
  const schedule = str(b.schedule, 60)
  const langRaw = str(b.lang, 10)
  const lang = isLang(langRaw) ? langRaw : 'ko'
  // 배포 뒤 확인용으로 보낸 문의. 알림 제목에 표시하고, 저장 문서에도 남겨 찾아 지우기 쉽게 한다.
  const test = /^\[(시험|TEST)\]/i.test(message)

  const rate = await checkRateLimit(`inquiry_${getClientIp(req)}`, false, MAX_PER_HOUR)
  if (!rate.allowed) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429 })
  }

  if (!adminDb) {
    console.error('[Inquiry] Firestore admin not configured')
    return NextResponse.json({ error: 'Service unavailable' }, { status: 503 })
  }

  // 저장이 실패해도 문의는 카톡으로 보낸다 — 방문자가 다시 보내지 않으면 그대로 사라지기 때문.
  let docId: string | null = null
  try {
    const ref = await adminDb.collection('inquiries').add({
      product,
      budget,
      name,
      contact,
      message,
      schedule,
      lang,
      test,
      source: 'chat',
      createdAt: FieldValue.serverTimestamp(),
      expireAt: Timestamp.fromMillis(Date.now() + RETENTION_MS),
    })
    docId = ref.id
  } catch (err) {
    console.error('[Inquiry] save failed', err instanceof Error ? err.message : err)
  }

  // 알림은 응답 뒤에. await 없이 던지면 서버리스 함수가 멈추며 사라진다(sideEffects.ts와 같은 이유).
  after(async () => {
    const lines = [
      `상품: ${PRODUCT_LABEL[product]}`,
      `예산: ${BUDGET_LABEL[budget]}`,
      schedule && `일정: ${schedule}`,
      name && `이름: ${name}`,
      `연락처: ${contact}`,
      `언어: ${lang}`,
      '',
      message,
      '',
      docId ? `문서: inquiries/${docId}` : '⚠️ 저장 실패 — 이 알림이 유일한 기록',
    ].filter((l): l is string => typeof l === 'string')
    await notifyInquiry(lines, test).catch((err: unknown) =>
      console.error('[Inquiry] notify failed', err instanceof Error ? err.message : err),
    )
  })

  if (!docId) return NextResponse.json({ error: 'Service unavailable' }, { status: 503 })
  return NextResponse.json({ ok: true })
}
