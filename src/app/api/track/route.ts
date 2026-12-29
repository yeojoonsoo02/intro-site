import { NextRequest, NextResponse } from 'next/server'
import { adminDb, FieldValue, Timestamp } from '@/lib/firebaseAdmin'
import { getClientIp } from '@/lib/clientIp'
import { checkRateLimit, consumeDailyBudget } from '@/lib/rateLimit'
import { deviceFromUa, sanitizeBatch, siteOf, SITE_ROOT } from '@/lib/siteEvents'
import { isBot } from '../gemini/security'

// 방문 기록을 받는 곳. 브라우저(lib/track.ts)가 몇 초에 한 번, 그리고 화면을 떠날 때 묶음으로 보낸다.
// 다른 사이트에 넣은 기록 스크립트(/t.js)도 여기로 보낸다 — 어느 사이트 것인지는 요청의 Origin 으로 서버가 정한다.
//
// 누구나 부를 수 있는 쓰기 통로라 세 겹으로 막는다: 봇·다른 사이트 거절 → 정해 둔 모양만 통과(siteEvents.ts)
// → IP당 시간당 묶음 수 + 사이트 전체 하루 묶음 수. IP는 횟수 제한에만 쓰고 기록에는 넣지 않는다.

const MAX_BATCHES_PER_HOUR = 300
// 하루 묶음 상한(사이트마다 따로 센다). 묶음 하나에 기록이 최대 30개라 최악의 날에도 사이트당 쓰기 9만 건에서 멈춘다.
const MAX_BATCHES_PER_DAY = 3000
// 기록을 남겨 두는 기간. site_events 컬렉션에 expireAt 필드로 TTL 정책을 켜 두면 Firestore가 지운다.
const RETENTION_MS = 365 * 24 * 60 * 60 * 1000

const header = (req: NextRequest, name: string): string => {
  const raw = req.headers.get(name) ?? ''
  try {
    return decodeURIComponent(raw).slice(0, 60)
  } catch {
    return raw.slice(0, 60)
  }
}

/** 요청을 보낸 페이지가 어느 사이트인지(받지 않는 곳이면 null) */
function siteFrom(req: NextRequest): string | null {
  const source = req.headers.get('origin') || req.headers.get('referer') || ''
  return siteOf(source, req.headers.get('host'))
}

/** 다른 사이트의 브라우저가 응답을 읽을 수 있게 하는 머리말. 받는 사이트에만 준다. */
function corsHeaders(req: NextRequest, site: string | null): Record<string, string> {
  const origin = req.headers.get('origin')
  if (!origin || !site) return {}
  return { 'Access-Control-Allow-Origin': origin, Vary: 'Origin' }
}

// 다른 사이트의 사전 확인. 스크립트는 사전 확인이 필요 없는 단순 요청(text/plain)으로 보내지만,
// JSON 으로 보내는 곳이 생겨도 막히지 않게 답해 둔다.
export function OPTIONS(req: NextRequest): NextResponse {
  const cors = corsHeaders(req, siteFrom(req))
  return new NextResponse(null, {
    status: 204,
    headers: cors['Access-Control-Allow-Origin']
      ? { ...cors, 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '86400' }
      : {},
  })
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  const site = siteFrom(req)
  const cors = corsHeaders(req, site)
  if (!site || isBot(req, () => true)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  // 다른 사이트는 text/plain 으로 보낸다 — 본문은 어느 쪽이든 JSON 글자다.
  const batch = sanitizeBatch(await req.json().catch(() => null))
  if (!batch) {
    return NextResponse.json({ error: 'Invalid events' }, { status: 400, headers: cors })
  }
  if (!adminDb) return new NextResponse(null, { status: 204, headers: cors })

  // 소개 사이트의 하루 한도 이름은 그대로 둔다(이미 세고 있는 값).
  const budget = site === SITE_ROOT ? 'events' : `events_${site}`
  const limit = await checkRateLimit(`ev_${getClientIp(req)}`, false, MAX_BATCHES_PER_HOUR)
  if (!limit.allowed || !(await consumeDailyBudget(budget, MAX_BATCHES_PER_DAY))) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429, headers: cors })
  }

  const ua = deviceFromUa(req.headers.get('user-agent') ?? '')
  const country = header(req, 'x-vercel-ip-country')
  const expireAt = Timestamp.fromMillis(Date.now() + RETENTION_MS)

  try {
    const write = adminDb.batch()
    for (const event of batch.events) {
      // 기기·지역 상세는 방문 시작 기록에만 붙인다. 서버가 읽은 값이라 브라우저가 보낸 같은 이름을 덮는다.
      const p =
        event.type === 'session_start'
          ? {
              ...event.p,
              os: ua.os,
              browser: ua.browser,
              region: header(req, 'x-vercel-ip-country-region'),
              city: header(req, 'x-vercel-ip-city'),
            }
          : event.p
      write.set(adminDb.collection('site_events').doc(), {
        ...event,
        p,
        site,
        sid: batch.sid,
        vid: batch.vid,
        own: batch.own,
        c: country,
        d: ua.device,
        at: FieldValue.serverTimestamp(),
        expireAt,
      })
    }
    await write.commit()
  } catch (err) {
    console.error('[track] write error', err instanceof Error ? err.message : String(err))
    return NextResponse.json({ error: 'Write failed' }, { status: 500, headers: cors })
  }
  return new NextResponse(null, { status: 204, headers: cors })
}
