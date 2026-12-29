import { NextRequest, NextResponse } from 'next/server'
import { getClientIp } from '@/lib/clientIp'
import { checkRateLimit, checkDailyBudget, consumeDailyBudget } from '@/lib/rateLimit'
import { adminAuth } from '@/lib/firebaseAdmin'
import { buildSystemPrompt } from './systemPrompt'
import { chatProvider, startChatStream, type ChatProvider, type ChatStream } from './model'
import { isBot, resolveFallbackUrl } from './security'
import { createReplyFilter, filterReply } from './replyFilter'
import { fireSideEffects } from './sideEffects'
import { visitRef, type VisitRef } from '@/lib/siteEvents'
import {
  sanitizeHistory,
  formatHistoryForPrompt,
  wasHistoryTruncated,
  type HistoryTurn,
} from './history'

const MAX_MESSAGE_LENGTH = 2000
// 외부 fallback 서비스가 멈추면 함수가 최대 실행 시간까지 붙잡힌다.
const FALLBACK_TIMEOUT_MS = 20_000
const FALLBACK_REPLY = '그건 좀 대답하기 어렵네. 다른 거 물어봐!'

const pickNumber = (v: unknown): number | undefined =>
  typeof v === 'number' && Number.isFinite(v) ? v : undefined

export async function POST(req: NextRequest): Promise<NextResponse> {
  if (isBot(req)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  // 읽기 전용 예산 확인(차감 X) — 실제 차감은 모든 검증 통과 후 consumeDailyBudget으로.
  if (!(await checkDailyBudget())) {
    return NextResponse.json(
      { error: 'Daily limit reached. Please try again tomorrow.' },
      { status: 429 },
    )
  }

  const body = await req.json().catch(() => null)
  if (!body || typeof body !== 'object') {
    return NextResponse.json({ error: 'Invalid request body' }, { status: 400 })
  }
  // 공백만 들어온 요청도 통과해 Gemini 호출과 일일 예산을 소모하고 있었다.
  // ("   "는 truthy라 아래 !message 검사를 지나간다.)
  const rawMessage = body.message || body.prompt
  const message = typeof rawMessage === 'string' ? rawMessage.trim() : rawMessage

  // 입력 검증은 rate limit보다 먼저 한다 — 빈 메시지·과대 입력이 방문자의 질문 횟수를
  // 깎아 먹지 않게.
  if (!message || typeof message !== 'string') {
    return NextResponse.json({ error: 'Missing prompt' }, { status: 400 })
  }
  if (message.length > MAX_MESSAGE_LENGTH) {
    return NextResponse.json(
      { error: `Message too long (max ${MAX_MESSAGE_LENGTH} chars)` },
      { status: 400 },
    )
  }

  // 로그인 등급·식별을 서버에서 Firebase ID 토큰으로 검증한다. 클라이언트가 보낸 email
  // 문자열은 더 이상 신뢰하지 않음(한도 위조·강등 방지). 토큰 없거나 위조/만료면 게스트로 처리.
  let verifiedUser: { uid: string; email: string } | null = null
  const idToken = typeof body.idToken === 'string' ? body.idToken : null
  if (idToken && adminAuth) {
    try {
      const decoded = await adminAuth.verifyIdToken(idToken)
      verifiedUser = { uid: decoded.uid, email: decoded.email ?? '' }
    } catch {
      verifiedUser = null
    }
  }
  const isLoggedIn = !!verifiedUser
  const userInfo = verifiedUser
    ? { uid: verifiedUser.uid, email: verifiedUser.email }
    : null

  // 방문 기록과 잇는 무작위 세션 번호(없을 수도 있다). 대화 로그에만 붙인다.
  const visit = visitRef(body)

  const ip = getClientIp(req)
  // 로그인 사용자는 uid 기준으로 제한(IP 공유 환경에서도 정확). 게스트는 IP 기준.
  const rateLimitKey = verifiedUser ? `uid_${verifiedUser.uid}` : ip
  const rateLimit = await checkRateLimit(rateLimitKey, isLoggedIn)
  // 로그인 사용자는 uid로만 세면 구글 계정을 여러 개 만들어 하루 예산을 다 쓸 수 있다.
  // 같은 IP의 로그인 요청을 모두 합쳐서도 로그인 한도(시간당 60회)를 넘지 못하게 한다.
  const ipLimit =
    verifiedUser && rateLimit.allowed ? await checkRateLimit(`users_${ip}`, true) : rateLimit
  if (!rateLimit.allowed || !ipLimit.allowed) {
    return NextResponse.json(
      { error: 'Too many requests. Please try again later.', remaining: 0, isLoggedIn },
      { status: 429, headers: { 'X-RateLimit-Remaining': '0' } },
    )
  }

  // 모든 검증·per-IP 제한 통과 후 실제 외부 호출 직전에만 전역 예산 차감(빈/봇/초과 요청 방어)
  if (!(await consumeDailyBudget())) {
    return NextResponse.json(
      { error: 'Daily limit reached. Please try again tomorrow.' },
      { status: 429 },
    )
  }

  // 최근 대화(최대 3턴). 클라이언트 입력이므로 역할 순서·길이·개수를 서버에서 강제한다.
  const history = sanitizeHistory(body.history)
  const historyTruncated = wasHistoryTruncated(body.history)

  // ANTHROPIC_API_KEY 가 있으면 Claude, 없으면 GEMINI_API_KEY 로 Gemini, 둘 다 없으면 외부 대체 서비스로
  const provider = chatProvider()
  if (!provider) {
    return await proxyToFallback(message, userInfo, rateLimit.remaining, history, historyTruncated, visit)
  }

  return await callModel(provider, message, userInfo, rateLimit.remaining, history, historyTruncated, visit)
}

// 포트폴리오 상세(수치·사례)는 질문에 프로젝트 얘기가 있을 때만 넣는다. 그런데 앞 답에서
// 이미 상세를 말했는데 다음 질문("실패해 본 적은?")에 그 말이 없으면 상세가 빠지고, 모델이 방금
// 자기가 한 말을 지어낸 것으로 알고 취소해 버린다(2026-12-12 채용 질문 시험). 최근 대화도 같이 본다.
function contextQuery(message: string, history: HistoryTurn[]): string {
  const recent = history.slice(-4).map((h) => h.parts.map((p) => p.text).join(' '))
  return [message, ...recent].join('\n')
}

async function proxyToFallback(
  message: string,
  userInfo: Record<string, unknown> | null,
  remaining: number,
  history: HistoryTurn[],
  historyTruncated: boolean,
  visit: VisitRef | null,
): Promise<NextResponse> {
  const url = resolveFallbackUrl()
  if (!url) {
    console.error(
      'Gemini API not configured: GEMINI_API_KEY missing and no allowed GEMINI_API_FALLBACK_URL',
    )
    return NextResponse.json({ error: 'Service unavailable' }, { status: 503 })
  }

  try {
    const systemPrompt = await buildSystemPrompt(contextQuery(message, history), { historyTruncated })
    // 외부 서비스는 단일 문자열만 받으므로 대화 맥락을 텍스트로 풀어 붙인다.
    const recent = formatHistoryForPrompt(history)
    const augmentedMessage = recent
      ? `${systemPrompt}\n\n### 최근 대화:\n${recent}\n\n### 사용자 질문:\n${message}`
      : `${systemPrompt}\n\n### 사용자 질문:\n${message}`

    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: augmentedMessage }),
      signal: AbortSignal.timeout(FALLBACK_TIMEOUT_MS),
    })
    if (!res.ok) {
      console.error('External API error:', res.status, res.statusText)
      return NextResponse.json({ error: 'External API error' }, { status: 502 })
    }
    const contentType = res.headers.get('content-type') ?? ''
    if (!contentType.includes('application/json')) {
      console.error('External API returned non-JSON:', contentType)
      return NextResponse.json(
        { error: 'Invalid response from external API' },
        { status: 502 },
      )
    }
    const data = (await res.json()) as Record<string, unknown>
    const rawReply = data.reply ?? data.text
    const replyText = typeof rawReply === 'string' ? filterReply(rawReply).text : ''
    const reply = replyText || FALLBACK_REPLY

    fireSideEffects(message, reply, userInfo, !replyText, visit)
    return NextResponse.json({
      reply,
      // 외부 서비스가 자체 카운터를 주면 그것을, 아니면 우리 rate limit 잔여 횟수를 쓴다.
      remaining: pickNumber(data.remaining) ?? pickNumber(data.count) ?? remaining,
      limit: pickNumber(data.limit),
      used: pickNumber(data.used),
      reset: pickNumber(data.reset),
    })
  } catch (err) {
    console.error('Proxy error', err)
    return NextResponse.json({ error: 'Failed to fetch response' }, { status: 500 })
  }
}

// 응답을 통째로 기다렸다가 한 번에 내려주면 RAG·컨텍스트 준비 시간까지 더해져
// 체감 대기가 길다. 토큰 과금은 동일하므로 스트리밍이 순수 이득이다.
async function callModel(
  provider: ChatProvider,
  message: string,
  userInfo: Record<string, unknown> | null,
  remaining: number,
  history: HistoryTurn[],
  historyTruncated: boolean,
  visit: VisitRef | null,
): Promise<NextResponse> {
  try {
    const systemPrompt = await buildSystemPrompt(contextQuery(message, history), { historyTruncated })
    // 네트워크·일시 오류만 1회 재시도. Safety 차단은 재시도하지 않는다 —
    // 리프레이밍으로 정책을 우회하게 되는 걸 막기 위함. (Claude 는 SDK 가 연결 오류를 알아서 재시도한다)
    let stream: ChatStream | null = null
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        stream = await startChatStream(provider, systemPrompt, history, message)
        break
      } catch (retryErr) {
        console.warn(
          `${provider} attempt ${attempt} failed:`,
          retryErr instanceof Error ? retryErr.message : retryErr,
        )
      }
    }

    if (!stream) {
      fireSideEffects(message, FALLBACK_REPLY, userInfo, true, visit)
      return textResponse(FALLBACK_REPLY, remaining)
    }

    // 로그·알림은 답변 전문이 있어야 하는데 그건 스트림이 끝나야 정해진다. 요청 처리 중인
    // 지금 after()에 예약해 두고, 전문은 스트림이 끝날 때 채워 준다.
    let resolveReply: (text: string) => void = () => {}
    const replyDone = new Promise<string>((resolve) => {
      resolveReply = resolve
    })
    let streamFailed = false
    fireSideEffects(message, replyDone, userInfo, replyDone.then(() => streamFailed), visit)

    const encoder = new TextEncoder()
    const activeStream = stream
    const body = new ReadableStream<Uint8Array>({
      async start(controller) {
        let full = ''
        // 맨 앞 추임새를 떼고 프롬프트 유출을 끊는다(replyFilter.ts).
        const filter = createReplyFilter()
        try {
          for await (const piece of activeStream.pieces) {
            const out = filter.push(piece)
            if (out) controller.enqueue(encoder.encode(out))
            if (filter.leaked) {
              console.warn(`${provider} reply cut: system prompt leak detected`)
              break
            }
          }
        } catch (streamErr) {
          streamFailed = true
          console.error(`${provider} stream error`, streamErr)
        }

        // 방문자가 중간에 창을 닫으면 enqueue·close가 던진다. 그래도 받은 데까지는 기록한다.
        try {
          // 첫 글자를 판단하느라 붙잡아 둔 글이 있으면 마저 내보낸다.
          const rest = filter.flush()
          if (rest) controller.enqueue(encoder.encode(rest))
          full = filter.text
          // 빈 응답은 절대 내보내지 않는다(시스템 프롬프트의 절대 규칙과 동일한 취지).
          if (!full.trim()) {
            full = FALLBACK_REPLY
            controller.enqueue(encoder.encode(full))
          }
          controller.close()
        } catch {
          // 이미 닫힌 스트림 — 보낼 곳이 없을 뿐 기록은 남긴다.
        } finally {
          resolveReply((full || filter.text).trim())
        }
      },
    })

    return new NextResponse(body, {
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'X-RateLimit-Remaining': String(remaining),
        'Cache-Control': 'no-store',
        // 프록시가 스트림을 모아뒀다 한 번에 흘리는 것을 막는다.
        'X-Accel-Buffering': 'no',
      },
    })
  } catch (err) {
    console.error(`${provider} API error`, err)
    return NextResponse.json({ error: 'Failed to fetch response' }, { status: 500 })
  }
}

function textResponse(text: string, remaining: number): NextResponse {
  return new NextResponse(text, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'X-RateLimit-Remaining': String(remaining),
      'Cache-Control': 'no-store',
    },
  })
}
