import { test, expect } from '@playwright/test';
import { buildInquiryPrefill, collectInquiryLines, guessBudget } from '@/features/prompt/inquiryPrefill';

// 챗봇 대화 → 문의 폼 미리 채우기. 방문자가 친 문장만 옮기고, 예산은 돈 단위가 붙은 숫자만 읽는다.

const chat = [
  { role: 'user', text: '취미가 뭐야?' },
  { role: 'assistant', text: '클라이밍 해' },
  { role: 'user', text: '랜딩 페이지 만들어 줄 수 있어?' },
  { role: 'assistant', text: '응 26만 원부터야. 어떤 가게야?', inquiry: true },
  { role: 'user', text: '필라테스 스튜디오야' },
  { role: 'assistant', text: '오류', error: true },
  { role: 'assistant', text: '6페이지가 맞겠다. 언제까지?', inquiry: true },
  { role: 'user', text: '다음 달 초, 예산은 50만 원쯤' },
] as const;

test.describe('문의 미리 채우기', () => {
  test('외주 이야기가 시작된 질문부터 방문자 문장만 모은다', () => {
    expect(collectInquiryLines(chat)).toEqual([
      '랜딩 페이지 만들어 줄 수 있어?',
      '필라테스 스튜디오야',
      '다음 달 초, 예산은 50만 원쯤',
    ]);
  });

  test('외주 답이 없으면 아무것도 채우지 않는다', () => {
    expect(buildInquiryPrefill(chat.slice(0, 2))).toEqual({ message: '', budget: 'undecided' });
  });

  test('모은 문장과 예산 구간을 함께 돌려준다', () => {
    const p = buildInquiryPrefill(chat);
    expect(p.budget).toBe('30to80');
    expect(p.message).toContain('필라테스');
    expect(p.message).not.toContain('취미');
    expect(p.message).not.toContain('26만'); // 챗봇이 한 말은 넣지 않는다
  });

  for (const [text, want] of [
    ['30만원 이하로', 'under30'],
    ['예산 50만 원', '30to80'],
    ['100만원 정도', '80to150'],
    ['1.5백만원', '80to150'],
    ['200만 원까지 가능', 'over150'],
    ['500,000원', '30to80'],
    ['around 300k KRW', 'under30'],
    ['₩1,200,000', '80to150'],
    ['처음엔 30만 원 생각했는데 100만 원까지 돼', '80to150'],
    ['3페이지면 돼', 'undecided'],
    ['010-1234-5678', 'undecided'],
    ['아직 모르겠어', 'undecided'],
  ] as const) {
    test(`예산 읽기: ${text} → ${want}`, () => {
      expect(guessBudget(text)).toBe(want);
    });
  }
});
