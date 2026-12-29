import { adminDb, FieldValue } from '@/lib/firebaseAdmin'

const MAX_USERINFO_FIELDS = 10
const MAX_USERINFO_VALUE_LENGTH = 200

function sanitizeUserInfo(
  info: Record<string, unknown>,
): Record<string, unknown> | null {
  const safe: Record<string, unknown> = {}
  let count = 0
  for (const [key, val] of Object.entries(info)) {
    if (count >= MAX_USERINFO_FIELDS) break
    if (typeof val === 'string') {
      safe[key] = val.slice(0, MAX_USERINFO_VALUE_LENGTH)
    } else if (typeof val === 'number' || typeof val === 'boolean') {
      safe[key] = val
    }
    count++
  }
  return Object.keys(safe).length > 0 ? safe : null
}

export async function saveChatLog(
  question: string,
  answer: string,
  userInfo?: Record<string, unknown>,
  // 정보가 없어 답하지 못한 질문 표시 — 지식으로 채워 넣어야 할 목록을 고르는 기준
  unanswered = false,
  // 방문 기록(site_events)과 잇는 세션 번호·내 기기 표시. 기록을 끈 브라우저는 없다.
  visit?: { sid: string; own: boolean } | null,
  // 모델 호출이 실패해 대체 문장이 나갔는지 — 통계에서 '답 실패'로 센다
  failed = false,
) {
  if (!adminDb) return
  try {
    const safeUserInfo = userInfo ? sanitizeUserInfo(userInfo) : null
    await adminDb.collection('chat_logs').add({
      question,
      answer,
      userInfo: safeUserInfo,
      unanswered,
      ...(failed ? { failed: true } : {}),
      ...(visit ? { sid: visit.sid, own: visit.own } : {}),
      createdAt: FieldValue.serverTimestamp(),
    })
  } catch (err) {
    console.error('Chat log save error:', err)
  }
}
