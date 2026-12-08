import { test, expect } from '@playwright/test';

// 서버 API가 "배포된 런타임에서" 실제로 뜨는지 본다.
//
// 왜: 2026-12-08 firebase-admin 14로 올렸을 때 로컬 빌드·e2e는 전부 통과했는데, Vercel 런타임에서
// firebase-admin/auth → jwks-rsa 가 ESM 전용 jose 를 require() 하다 ERR_REQUIRE_ESM 로 죽어
// /api/portfolio·/api/visits 가 500이 됐다(4분 뒤 되돌림). 사전 렌더된 페이지는 멀쩡해서 화면 시험으로는 안 잡힌다.
//
// 쓰는 법: main 에 합치기 전에 Vercel 미리보기 배포를 만들고 그 주소로 돌린다.
//   PLAYWRIGHT_BASE_URL=https://<미리보기>.vercel.app npx playwright test tests/api
// 비용·기록이 남지 않는 요청만 보낸다(모델 호출 없음, 방문 수 증가 없음, 문의 저장 없음).

const BROWSER_HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
  Accept: 'application/json',
  Referer: 'https://yeojoonsoo02.com/',
};

test.describe('서버 API 런타임', () => {
  test('/api/portfolio 는 Firestore 를 읽어 200과 내용을 돌려준다', async ({ request }) => {
    const res = await request.get('/api/portfolio?lang=ko', { headers: BROWSER_HEADERS });
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(body.hero?.headline).toBeTruthy();
  });

  test('/api/visits 는 이미 센 방문자에게 현재 값을 돌려준다(증가 없음)', async ({ request }) => {
    const res = await request.post('/api/visits', {
      headers: { ...BROWSER_HEADERS, Cookie: 'v=1' },
    });
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(body.counted).toBe(false);
    // Firestore 를 못 읽으면 0으로 떨어진다 — 0이면 런타임에서 admin SDK 가 죽은 것이다.
    expect(body.count).toBeGreaterThan(0);
  });

  test('/api/inquiry 는 모듈이 떠서 빈 요청을 400으로 거부한다(500 아님)', async ({ request }) => {
    const res = await request.post('/api/inquiry', { data: {}, headers: BROWSER_HEADERS });
    expect(res.status()).toBe(400);
  });
});

// 구조화 데이터: 페이지마다 자기 종류만 말해야 한다. 예전엔 홈용 ProfilePage 가 /about·404 까지 실렸다.
test.describe('구조화 데이터', () => {
  const types = async (request: import('@playwright/test').APIRequestContext, path: string): Promise<string[]> => {
    // 봇 UA 로 가져와야 언어 리디렉트 없이 원본을 본다.
    const html = await (await request.get(path, { headers: { 'User-Agent': 'Googlebot/2.1' } })).text();
    return [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1])['@type']);
  };

  test('홈에만 ProfilePage 가 있다', async ({ request }) => {
    expect(await types(request, '/')).toEqual(expect.arrayContaining(['WebSite', 'ProfilePage']));
    expect(await types(request, '/en')).toContain('ProfilePage');
    expect(await types(request, '/portfolio')).not.toContain('ProfilePage');
  });

  test('하위 페이지는 경로(BreadcrumbList)를 싣는다', async ({ request }) => {
    for (const path of ['/about', '/en/about', '/journey', '/portfolio', '/portfolio/ai-check']) {
      expect(await types(request, path), path).toContain('BreadcrumbList');
    }
  });
});
