// 챗봇이 외주 이야기를 하면 답 끝에 이 표시를 붙인다(systemPrompt.ts '외주 문의 규칙').
// 화면에는 표시 대신 "문의 남기기" 버튼이 뜬다. 모델이 어느 언어로 답해도 그대로 두도록 ASCII로 둔다.
export const INQUIRY_MARKER = '[[INQUIRY]]'

const MARKER_ALL = /\s*\[\[INQUIRY\]\]\s*/g

/**
 * 표시를 떼고, 표시가 있었는지 알려 준다.
 * 스트리밍 중에는 "[[INQ"처럼 반쯤 도착한 표시가 꼬리에 붙어 있을 수 있어 그것도 감춘다.
 */
export function splitInquiryMarker(raw: string): { text: string; inquiry: boolean } {
  const inquiry = raw.includes(INQUIRY_MARKER)
  let text = raw.replace(MARKER_ALL, ' ')
  for (let n = INQUIRY_MARKER.length - 1; n > 0; n--) {
    if (text.endsWith(INQUIRY_MARKER.slice(0, n))) {
      text = text.slice(0, -n)
      break
    }
  }
  return { text: text.trimEnd(), inquiry }
}
