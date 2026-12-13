// 페이지별 링크 미리보기 그림(/og/<경로>)에 들어갈 문구와 제목 맞춤 규칙.
// next/og 를 끌어오지 않는 순수 모듈이라 메타데이터·시험에서 그대로 쓴다.
//
// 그림 문구는 주소에 싣지 않고 여기 표(또는 Firestore 프로젝트 제목)에서만 고른다 —
// 쿼리로 아무 글자나 받으면 남이 이 도메인 이름으로 원하는 문구의 그림을 찍어 낼 수 있다.

export interface OgPage {
  /** 제목 위 작은 줄(페이지 종류) */
  kicker: string;
  /** 그림의 큰 제목. 페이지 <title>에서 사이트 이름 꼬리를 뗀 것 */
  title: string;
}

/** 프로젝트 상세(/portfolio/<id>)의 제목 앞줄 — 제목은 Firestore에서 읽는다 */
export const PROJECT_KICKER = '포트폴리오';

// 키는 앞 슬래시 없는 페이지 경로. 홈(/, /en …)은 /opengraph-image 의 프로필 그림을 그대로 쓴다.
export const OG_PAGES = {
  about: { kicker: '소개', title: '여준수 공식 소개' },
  'en/about': { kicker: 'About', title: 'Yeo Junsu (여준수)' },
  'ja/about': { kicker: '紹介', title: 'ヨ・ジュンス (여준수)' },
  'zh/about': { kicker: '个人介绍', title: '呂晙壽 (여준수)' },
  'es/about': { kicker: 'Sobre mí', title: 'Yeo Junsu (여준수)' },
  'fr/about': { kicker: 'À propos', title: 'Yeo Junsu (여준수)' },
  'de/about': { kicker: 'Über mich', title: 'Yeo Junsu (여준수)' },
  'pt/about': { kicker: 'Sobre', title: 'Yeo Junsu (여준수)' },
  'ru/about': { kicker: 'Обо мне', title: 'Yeo Junsu (여준수)' },
  journey: { kicker: '성장 기록', title: '시기별 사진 기록' },
  portfolio: { kicker: '포트폴리오', title: '프로젝트 · 기술 스택 · 경력' },
  'portfolio/ai-check': {
    kicker: '포트폴리오',
    title: '이거 AI야? SNS 압축에도 버티는 AI 이미지·영상 판별기',
  },
  'portfolio/ai-check/demo': {
    kicker: '웹 데모',
    title: '이거 AI야? SNS 압축에도 버티는 AI 이미지 판별기',
  },
  'portfolio/english-roommate': { kicker: '포트폴리오', title: '먼저 말 거는 영어 룸메이트' },
  'portfolio/english-roommate/demo': { kicker: '가상 기기 데모', title: '먼저 말 거는 영어 룸메이트' },
  'portfolio/lonely-radar': { kicker: '포트폴리오', title: '1인가구 생활 리듬 레이더' },
  'portfolio/lonely-radar/demo': { kicker: '시뮬레이터 데모', title: '1인가구 생활 리듬 레이더' },
  'portfolio/senior-cat': { kicker: '포트폴리오', title: '노령묘 화장실 무게 센서' },
  'portfolio/senior-cat/demo': { kicker: '시뮬레이터 데모', title: '노령묘 화장실 무게 센서' },
} as const satisfies Record<string, OgPage>;

export type OgPagePath = keyof typeof OG_PAGES;

export function isOgPagePath(path: string): path is OgPagePath {
  return Object.prototype.hasOwnProperty.call(OG_PAGES, path);
}

// ── 제목 맞춤 ────────────────────────────────────────────────
// 그림 제목 칸: 1200 너비에서 좌우 여백·왼쪽 선을 뺀 폭. 네이버 블로그가 좌우를 조금 잘라도 남는 안쪽.
export const TITLE_BOX_WIDTH = 920;

// 큰 글자부터 시도한다. 줄 수가 넘치면 다음 크기로, 가장 작은 크기에서도 넘치면 말줄임.
const SIZES = [
  { fontSize: 88, lines: 2 },
  { fontSize: 72, lines: 2 },
  { fontSize: 60, lines: 3 },
] as const;

// 이모지는 그림에서 뺀다 — 그림용 이모지 글꼴을 싣지 않아 빈 네모(두부)로 찍힌다.
const EMOJI = /[\p{Extended_Pictographic}\p{Regional_Indicator}\u{FE0F}\u{200D}\u{20E3}\u{1F3FB}-\u{1F3FF}]/gu;

export function cleanOgTitle(raw: string): string {
  return raw.replace(EMOJI, '').replace(/\s+/g, ' ').trim();
}

// 글자 하나가 차지하는 대략의 폭(글자 크기 대비). Pretendard Bold 기준 어림값.
function charWidth(ch: string): number {
  if (ch === ' ') return 0.26;
  if (/[ᄀ-ᇿ　-鿿가-힯豈-﫿＀-￯]/u.test(ch)) return 0.96;
  if (/[A-Z0-9]/.test(ch)) return 0.66;
  if (/[a-z]/.test(ch)) return 0.56;
  return 0.5; // 문장부호·기타 라틴
}

function textWidth(text: string, fontSize: number): number {
  let w = 0;
  for (const ch of text) w += charWidth(ch);
  return w * fontSize;
}

export interface FittedTitle {
  text: string;
  fontSize: number;
  lines: number;
}

/**
 * 제목을 그림 칸에 맞춘다: 이모지를 빼고, 들어가는 가장 큰 글자 크기를 고르고,
 * 그래도 길면 말줄임(…)으로 자른다. 줄바꿈 손실을 감안해 칸의 85%만 채운다고 본다.
 * 그림에서는 lineClamp 로 한 번 더 막는다(어림이 빗나가도 칸을 넘지 않게).
 */
export function fitOgTitle(raw: string, fallback = '여준수'): FittedTitle {
  const text = cleanOgTitle(raw) || fallback;
  for (const { fontSize, lines } of SIZES) {
    if (textWidth(text, fontSize) <= TITLE_BOX_WIDTH * lines * 0.85) {
      return { text, fontSize, lines };
    }
  }
  const { fontSize, lines } = SIZES[SIZES.length - 1];
  const budget = TITLE_BOX_WIDTH * lines * 0.85 - textWidth('…', fontSize);
  let out = '';
  for (const ch of text) {
    if (textWidth(out + ch, fontSize) > budget) break;
    out += ch;
  }
  // 낱말 중간에서 잘렸으면 가까운 앞 공백까지 물린다("아주 긴 제…" 대신 "아주 긴…")
  const cutMidWord = text.length > out.length && text[out.length] !== ' ';
  const lastSpace = out.lastIndexOf(' ');
  if (cutMidWord && lastSpace > out.length * 0.7) out = out.slice(0, lastSpace);
  // 말줄임 앞에 여는 괄호·따옴표·공백이 남지 않게("(…" 대신 "…")
  return { text: `${out.replace(TRAILING_OPENERS, '')}…`, fontSize, lines };
}

// 어림이 빗나가 한 줄 더 필요해도 잘리지 않도록, 그림의 lineClamp 는 늘 3줄까지 허용한다.
// (88px 3줄도 1200×630 칸 안에 들어간다)
export const TITLE_MAX_LINES = 3;

// 말줄임 앞에서 떼어 낼 끝자락: 공백과 여는 괄호·따옴표
const TRAILING_OPENERS = /[\s([{<“‘"'「『《〈【〔]+$/u;

// 낱말 이음표(U+2060). 줄을 바꾸지 않을 자리에 넣는다. 폭이 0이라 그림에 보이지 않는다.
const WJ = '\u2060';

/**
 * 그림에 넣기 직전에 줄바꿈 자리를 정한다(fitOgTitle 다음에 부른다 — 폭 어림에 이음표가 섞이지 않게).
 * satori 의 keep-all 은 낱말 단위로 나눠 "(" 를 혼자 한 낱말로 보고 줄 끝에 남긴다.
 * 그래서 기본 규칙(유니코드 줄바꿈 — 괄호·따옴표를 뒷말에 붙인다)을 쓰고, 한글은 음절 사이에
 * 이음표를 넣어 낱말 중간에서 줄이 바뀌지 않게 한다(keep-all 과 같은 효과).
 */
export function lineBreakText(text: string): string {
  return text.replace(/([\uAC00-\uD7AF])(?=[\uAC00-\uD7AF])/gu, `$1${WJ}`);
}
