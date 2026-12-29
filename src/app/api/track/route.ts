import { NextRequest, NextResponse } from 'next/server'
import { adminDb, FieldValue, Timestamp } from '@/lib/firebaseAdmin'
import { getClientIp } from '@/lib/clientIp'
import { checkRateLimit, consumeDailyBudget } from '@/lib/rateLimit'
import { deviceFromUa, sanitizeBatch } from '@/lib/siteEvents'
import { isBot } from '../gemini/security'

// 방문 기록을 받는 곳. 브라우저(lib/track.ts)가 몇 초에 한 번, 그리고 화면을 떠날 때 묶음으로 보낸다.
//
// 누구나 부를 수 있는 쓰기 통로라 세 겹으로 막는다: 봇·다른 사이트 거절 → 정해 둔 모양만 통과(siteEvents.ts)
// → IP당 시간당 묶음 수 + 사이트 전체 하루 묶음 수. IP는 횟수 제한에만 쓰고 기록에는 넣지 않는다.

const MAX_BATCHES_PER_HOUR = 300
// 하루 묶음 상한. 묶음 하나에 기록이 최대 30개라 최악의 날에도 쓰기 9만 건에서 멈춘다.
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

export async function POST(req: NextRequest): Promise<NextResponse> {
  if (isBot(req)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  const batch = sanitizeBatch(await req.json().catch(() => null))
  if (!batch) {
    return NextResponse.json({ error: 'Invalid events' }, { status: 400 })
  }
  if (!adminDb) return new NextResponse(null, { status: 204 })

  const limit = await checkRateLimit(`ev_${getClientIp(req)}`, false, MAX_BATCHES_PER_HOUR)
  if (!limit.allowed || !(await consumeDailyBudget('events', MAX_BATCHES_PER_DAY))) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429 })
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
    return NextResponse.json({ error: 'Write failed' }, { status: 500 })
  }
  return new NextResponse(null, { status: 204 })
}
