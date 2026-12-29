import { test, expect } from '@playwright/test';

// /api/track 게이트. 저장까지 가는 요청은 보내지 않는다 — 시험이 운영 기록에 섞이지 않게.

const BROWSER_HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
  Accept: '*/*',
  Referer: `${process.env.PLAYWRIGHT_BASE_URL ?? `http://127.0.0.1:${process.env.PORT ?? 3000}`}/`,
};

const batch = {
  sid: 'testsession01',
  vid: 'testvisitor01',
  events: [{ type: 'pageview', path: '/', lang: 'ko', t: Date.now(), seq: 1, pv: 1, p: {} }],
};

test.describe('/api/track 게이트', () => {
  test('빈 요청은 400으로 거부한다(500 아님 — 모듈이 뜬다)', async ({ request }) => {
    const res = await request.post('/api/track', { data: {}, headers: BROWSER_HEADERS });
    expect(res.status()).toBe(400);
  });

  test('모르는 종류뿐인 묶음은 400으로 거부한다', async ({ request }) => {
    const res = await request.post('/api/track', {
      data: { ...batch, events: [{ ...batch.events[0], type: 'nope' }] },
      headers: BROWSER_HEADERS,
    });
    expect(res.status()).toBe(400);
  });

  test('봇은 403으로 거부한다', async ({ request }) => {
    const res = await request.post('/api/track', {
      data: batch,
      headers: { ...BROWSER_HEADERS, 'User-Agent': 'Mozilla/5.0 (compatible; Googlebot/2.1)' },
    });
    expect(res.status()).toBe(403);
  });

  test('다른 사이트에서 보낸 요청은 403으로 거부한다', async ({ request }) => {
    const res = await request.post('/api/track', {
      data: batch,
      headers: { ...BROWSER_HEADERS, Referer: 'https://evil.example/' },
    });
    expect(res.status()).toBe(403);
  });

  test('서브도메인의 다른 사이트에서 온 요청은 문을 통과한다(빈 묶음이라 400 — 403 아님)', async ({ request }) => {
    const res = await request.post('/api/track', {
      data: JSON.stringify({}),
      headers: { ...BROWSER_HEADERS, Referer: 'https://gage.yeojoonsoo02.com/', Origin: 'https://gage.yeojoonsoo02.com', 'Content-Type': 'text/plain' },
    });
    expect(res.status()).toBe(400);
    expect(res.headers()['access-control-allow-origin']).toBe('https://gage.yeojoonsoo02.com');
  });

  test('다른 사이트의 사전 확인(OPTIONS)에 허락 머리말을 준다', async ({ request }) => {
    const res = await request.fetch('/api/track', {
      method: 'OPTIONS',
      headers: { ...BROWSER_HEADERS, Origin: 'https://gage.yeojoonsoo02.com', 'Access-Control-Request-Method': 'POST' },
    });
    expect(res.status()).toBe(204);
    expect(res.headers()['access-control-allow-origin']).toBe('https://gage.yeojoonsoo02.com');
    expect(res.headers()['access-control-allow-methods']).toContain('POST');
  });

  test('모르는 사이트에는 허락 머리말을 주지 않는다', async ({ request }) => {
    const res = await request.fetch('/api/track', {
      method: 'OPTIONS',
      headers: { ...BROWSER_HEADERS, Origin: 'https://evil.example', 'Access-Control-Request-Method': 'POST' },
    });
    expect(res.headers()['access-control-allow-origin']).toBeUndefined();
  });
});
