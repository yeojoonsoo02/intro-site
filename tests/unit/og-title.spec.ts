import { test, expect } from '@playwright/test';
import { cleanOgTitle, fitOgTitle, lineBreakText, OG_PAGES } from '@/components/seo/ogPages';

// 페이지별 미리보기 그림의 제목 맞춤. 그림을 그리지 않고 규칙만 본다(그림은 tests/e2e/og-images.spec.ts).

test('짧은 제목은 가장 큰 글자로 그대로 둔다', () => {
  const t = fitOgTitle('편집실');
  expect(t).toEqual({ text: '편집실', fontSize: 88, lines: 2 });
});

test('긴 한글 제목은 글자를 줄이고 3줄까지 쓴다', () => {
  const t = fitOgTitle('혼자 사는 20~30대를 위한 영어 말하기 기기 구상과 웹 데모');
  expect(t.fontSize).toBe(60);
  expect(t.lines).toBe(3);
  expect(t.text.endsWith('…')).toBe(false);
});

test('칸을 넘는 제목은 말줄임으로 자른다', () => {
  const raw = '아주 긴 제목 '.repeat(30);
  const t = fitOgTitle(raw);
  expect(t.fontSize).toBe(60);
  expect(t.text.endsWith('…')).toBe(true);
  expect(t.text.length).toBeLessThan(raw.length);
  // 잘린 앞부분은 원문 그대로
  expect(raw.startsWith(t.text.slice(0, -1))).toBe(true);
});

test('이모지는 빼고 영문·숫자·한글은 남긴다', () => {
  expect(cleanOgTitle('🚀 Tollgate for Jira 2.0 출시 🎉')).toBe('Tollgate for Jira 2.0 출시');
  // 합성 이모지(ZWJ)·국기·피부색·키캡
  expect(cleanOgTitle('가족 👨‍👩‍👧 여행 🇰🇷 손 👍🏽 1️⃣')).toBe('가족 여행 손 1');
  expect(cleanOgTitle('  여러   칸\n줄바꿈  ')).toBe('여러 칸 줄바꿈');
});

test('이모지만 있는 제목은 이름으로 대신한다', () => {
  expect(fitOgTitle('✨🔥').text).toBe('여준수');
});

test('영문이 많은 제목은 한글보다 넉넉하게 들어간다', () => {
  const en = fitOgTitle('PRehearsal — AI interview rehearsal for 105 companies');
  const ko = fitOgTitle('면접 연습 서비스 회사 백다섯 곳의 질문으로 미리 연습하는 도구');
  expect(en.text.endsWith('…')).toBe(false);
  expect(en.fontSize).toBeGreaterThanOrEqual(ko.fontSize);
});

test('표에 있는 모든 페이지 제목은 말줄임 없이 들어간다', () => {
  for (const [path, page] of Object.entries(OG_PAGES)) {
    const t = fitOgTitle(page.title);
    expect(t.text, path).toBe(page.title);
  }
});

test('말줄임 앞에 여는 괄호·따옴표가 혼자 남지 않는다', () => {
  // 자르는 자리가 여는 괄호 바로 뒤가 되도록 앞부분 길이를 바꿔 가며 본다
  for (let n = 30; n < 60; n++) {
    const raw = `${'가'.repeat(n)} (긴 괄호 설명) "따옴표" 「꺾쇠」 [대괄호] ${'나'.repeat(40)}`;
    const t = fitOgTitle(raw);
    if (!t.text.endsWith('…')) continue;
    expect(t.text, raw).not.toMatch(/[\s(\[{<“‘"'「『《〈【〔]…$/u);
  }
});

test('줄바꿈 자리: 한글 음절 사이에만 이음표를 넣고 글자는 그대로 둔다', () => {
  const WJ = '\u2060';
  expect(lineBreakText('영어 룸메이트')).toBe(`영${WJ}어 룸${WJ}메${WJ}이${WJ}트`);
  // 영문·숫자·괄호·한자·가나는 건드리지 않는다 — 괄호를 뒷말에 붙이는 일은 기본 줄바꿈 규칙이 한다
  expect(lineBreakText('PRehearsal (v2.3, 2026)')).toBe('PRehearsal (v2.3, 2026)');
  expect(lineBreakText('ヨ・ジュンス 呂晙壽')).toBe('ヨ・ジュンス 呂晙壽');
  // 이음표를 지우면 원문
  const mixed = '이거 AI야? SNS 압축에도 버티는 (시제품) 판별기';
  expect(lineBreakText(mixed).replaceAll(WJ, '')).toBe(mixed);
});

test('말줄임은 가능하면 낱말 사이에서 자른다', () => {
  const raw = '아주 긴 제목 '.repeat(30);
  const t = fitOgTitle(raw);
  // 잘린 앞부분 바로 뒤가 원문에서 공백이다 = 낱말 하나가 통째로 끝났다
  const head = t.text.slice(0, -1);
  expect(raw.startsWith(`${head} `)).toBe(true);
});
