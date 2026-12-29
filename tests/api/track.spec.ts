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
});
