import type { InquiryBudget } from './inquiryOptions'

// 대화에서 이미 말한 내용을 문의 폼에 미리 채운다.
// 챗봇이 "뭘 만들고 싶은지·예산·일정"을 물어 놓고 폼에서 같은 걸 다시 쓰게 하면 거기서 그만둔다.
// 모델에게 요약을 시키지 않는다 — 방문자가 직접 친 문장만 옮기고(지어낸 내용이 문의로 저장되지 않게),
// 예산 칸만 숫자를 읽어 구간으로 바꾼다. 방문자는 보내기 전에 전부 고칠 수 있다.

interface Line {
  role: 'user' | 'assistant'
  text: string
  error?: boolean
  inquiry?: boolean
}

export interface InquiryPrefill {
  message: string
  budget: InquiryBudget
}

const MESSAGE_MAX = 1000

/**
 * 외주 이야기가 시작된 질문부터 방문자가 친 문장을 모은다.
 * 그 앞의 잡담("취미가 뭐야?")은 문의에 넣지 않는다.
 */
export function collectInquiryLines(messages: readonly Line[]): string[] {
  const firstInquiry = messages.findIndex((m) => m.role === 'assistant' && m.inquiry)
  if (firstInquiry < 0) return []
  // 외주 답을 끌어낸 질문 = 그 답 바로 앞의 방문자 문장
  let start = firstInquiry
  for (let i = firstInquiry - 1; i >= 0; i--) {
    if (messages[i].role === 'user') {
      start = i
      break
    }
  }
  return messages
    .slice(start)
    .filter((m) => m.role === 'user' && !m.error)
    .map((m) => m.text.trim())
    .filter(Boolean)
}

/**
 * 문장에서 예산을 읽어 폼의 구간으로 바꾼다. 못 읽으면 'undecided'.
 * "50만원", "100만 원 정도", "1.5백만원", "500,000원", "300k KRW", "₩800,000" 을 읽는다.
 * 숫자만 덩그러니 있는 경우(전화번호·페이지 수)는 읽지 않는다 — 돈 단위가 붙어야 한다.
 */
export function guessBudget(text: string): InquiryBudget {
  const won = parseWon(text)
  if (won === null) return 'undecided'
  if (won <= 300_000) return 'under30'
  if (won <= 800_000) return '30to80'
  if (won <= 1_500_000) return '80to150'
  return 'over150'
}

function parseWon(text: string): number | null {
  const num = (s: string): number => Number(s.replace(/,/g, ''))
  let m: RegExpExecArray | null
  // 마지막에 말한 금액이 가장 최근 생각이므로 뒤에서부터 본다.
  const found: { at: number; won: number }[] = []
  const add = (re: RegExp, toWon: (n: number) => number): void => {
    re.lastIndex = 0
    while ((m = re.exec(text))) {
      const n = num(m[1])
      if (Number.isFinite(n) && n > 0) found.push({ at: m.index, won: toWon(n) })
    }
  }
  add(/(\d+(?:\.\d+)?)\s*백\s*만\s*원?/g, (n) => n * 1_000_000)
  add(/(\d[\d,]*(?:\.\d+)?)\s*만\s*원?/g, (n) => n * 10_000)
  add(/(\d[\d,]{4,})\s*원/g, (n) => n)
  add(/₩\s*(\d[\d,]{4,})/g, (n) => n)
  add(/(\d[\d,]{4,})\s*(?:KRW|won)\b/gi, (n) => n)
  add(/(\d+(?:\.\d+)?)\s*k\s*(?:KRW|won)\b/gi, (n) => n * 1_000)
  add(/(\d+(?:\.\d+)?)\s*(?:m|million)\s*(?:KRW|won)\b/gi, (n) => n * 1_000_000)
  if (found.length === 0) return null
  // "1.5백만원"은 백만·만 두 패턴에 다 걸린다 — 같은 자리면 큰 단위를 따른다.
  found.sort((a, b) => b.at - a.at || b.won - a.won)
  const last = found[0]
  const sameSpot = found.filter((f) => Math.abs(f.at - last.at) <= 4)
  return Math.max(...sameSpot.map((f) => f.won))
}

export function buildInquiryPrefill(messages: readonly Line[]): InquiryPrefill {
  const lines = collectInquiryLines(messages)
  return {
    message: lines.join('\n').slice(0, MESSAGE_MAX),
    budget: guessBudget(lines.join('\n')),
  }
}
