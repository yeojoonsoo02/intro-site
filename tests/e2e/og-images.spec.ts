import { test, expect, type APIRequestContext } from '@playwright/test';

// 링크 미리보기(카톡·네이버 블로그·X)가 받는 원본 HTML의 og 메타와 그 그림을 확인한다.
// 페이지마다 자기 제목이 든 그림(/og/<경로>)을 가리키고, 그 주소가 실제 PNG를 돌려줘야 한다.

const PAGES: { page: string; image: string; alt: RegExp }[] = [
  { page: '/', image: '/opengraph-image', alt: /여준수/ },
  { page: '/about', image: '/og/about', alt: /공식 소개/ },
  { page: '/en/about', image: '/og/en/about', alt: /Yeo Junsu/ },
  { page: '/ja/about', image: '/og/ja/about', alt: /ヨ・ジュンス/ },
  { page: '/zh/about', image: '/og/zh/about', alt: /呂晙壽/ },
  { page: '/journey', image: '/og/journey', alt: /사진 기록/ },
  { page: '/portfolio', image: '/og/portfolio', alt: /프로젝트/ },
  { page: '/portfolio/senior-cat', image: '/og/portfolio/senior-cat', alt: /노령묘/ },
  { page: '/portfolio/ai-check/demo', image: '/og/portfolio/ai-check/demo', alt: /이거 AI야/ },
  // Firestore 프로젝트 — 제목은 데이터에서 온다
  { page: '/portfolio/tollgate-for-jira', image: '/og/portfolio/tollgate-for-jira', alt: /Tollgate for Jira/ },
  { page: '/portfolio/yeojoonsoo02-db', image: '/og/portfolio/yeojoonsoo02-db', alt: /\S/ },
];

function meta(html: string, attr: 'property' | 'name', key: string): string | null {
  const re = new RegExp(`<meta ${attr}="${key.replace(/[:.]/g, '\\$&')}" content="([^"]*)"`);
  return re.exec(html)?.[1]?.replace(/&amp;/g, '&') ?? null;
}

async function expectPng(request: APIRequestContext, url: string): Promise<void> {
  const res = await request.get(url);
  expect(res.status(), url).toBe(200);
  expect(res.headers()['content-type'], url).toContain('image/png');
  const body = await res.body();
  expect(body.subarray(1, 4).toString(), url).toBe('PNG');
  // 1200×630 — PNG IHDR의 너비·높이
  expect(body.readUInt32BE(16), url).toBe(1200);
  expect(body.readUInt32BE(20), url).toBe(630);
}

for (const { page, image, alt } of PAGES) {
  test(`${page} 의 og·twitter 그림은 ${image}`, async ({ request }) => {
    const res = await request.get(page);
    expect(res.status()).toBe(200);
    const html = await res.text();

    const og = meta(html, 'property', 'og:image');
    const tw = meta(html, 'name', 'twitter:image');
    expect(og, 'og:image').not.toBeNull();
    expect(tw, 'twitter:image').not.toBeNull();

    const ogUrl = new URL(og!);
    expect(ogUrl.pathname).toBe(image);
    // 그림을 바꾸면 주소가 바뀌어 카톡·네이버 캐시를 비켜 가도록 판 번호가 붙어 있다
    expect(ogUrl.searchParams.get('v')).toMatch(/^\d{8}$/);
    if (image.startsWith('/og/')) expect(new URL(tw!).pathname).toBe(image);

    expect(meta(html, 'property', 'og:image:width')).toBe('1200');
    expect(meta(html, 'property', 'og:image:height')).toBe('630');
    expect(meta(html, 'property', 'og:image:alt') ?? '').toMatch(alt);

    await expectPng(request, ogUrl.pathname + ogUrl.search);
  });
}

test('표에 없는 경로·없는 프로젝트의 그림은 404', async ({ request }) => {
  for (const url of ['/og/nope', '/og/portfolio/does-not-exist', '/og/portfolio', '/og/about/extra']) {
    const res = await request.get(url);
    if (url === '/og/portfolio') {
      expect(res.status(), url).toBe(200); // 목록 페이지 그림은 있다
      continue;
    }
    expect(res.status(), url).toBe(404);
  }
});
