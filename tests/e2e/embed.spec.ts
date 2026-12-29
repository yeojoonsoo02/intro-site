import { test, expect, type Page } from '@playwright/test';

// 다른 사이트에 넣는 기록 스크립트(/t.js). 다른 주소의 페이지가 이 스크립트를 불러 쓰는 상황을 만든다.
// 기록은 스크립트를 받아 온 곳의 /api/track 으로 가야 한다. 서버로는 보내지 않는다(가짜 응답).

test.use({ locale: 'ko-KR' });

// 다른 사이트 노릇을 하는 주소. 진짜 서버는 없고 아래 가짜 응답이 페이지를 준다.
const OTHER = 'http://localhost:4999';

interface SentEvent {
  type: string;
  path: string;
  pv: number;
  p: Record<string, string | number | boolean>;
}

async function openOtherSite(page: Page, baseURL: string, opts: { asHuman?: boolean } = {}): Promise<{ events: () => SentEvent[]; urls: string[]; contentTypes: string[] }> {
  const batches: Array<{ events: SentEvent[] }> = [];
  const urls: string[] = [];
  const contentTypes: string[] = [];
  // 가짜 응답으로 만든 페이지가 로컬 서버(127.0.0.1)의 스크립트를 부르면 크롬이 막는다(로컬 네트워크 보호).
  // 로컬에서 시험할 때만 걸리는 일이라 이 주소에 허락을 준다. 미리보기(https)를 상대로 돌릴 때는 해당 없다.
  await page.context().grantPermissions(['local-network-access'], { origin: OTHER });
  await page.addInitScript((asHuman) => {
    if (asHuman) Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false });
    // 닫힐 때 나가는 beacon 은 가짜 응답을 거치지 않는다 — 시험에서는 보내지 않는다.
    Navigator.prototype.sendBeacon = () => true;
  }, opts.asHuman !== false);
  await page.route('**/api/track', async (route) => {
    urls.push(route.request().url());
    contentTypes.push(route.request().headers()['content-type'] ?? '');
    batches.push(route.request().postDataJSON() as { events: SentEvent[] });
    await route.fulfill({ status: 204, headers: { 'Access-Control-Allow-Origin': OTHER } });
  });
  await page.route(`${OTHER}/**`, (route) =>
    route.fulfill({
      contentType: 'text/html; charset=utf-8',
      body: `<!doctype html><html lang="ko"><head><title>다른 사이트</title><script defer src="${baseURL}/t.js"></script></head>
<body><header><nav><a id="pricing" href="/pricing">요금 보기</a></nav></header>
<main style="height:3000px"><button id="buy">구매하기</button>
<button id="spa" onclick="history.pushState({}, '', '/reports/7')">리포트 열기</button></main></body></html>`,
    }),
  );
  await page.goto(`${OTHER}/`);
  return { events: () => batches.flatMap((b) => b.events), urls, contentTypes };
}

const types = (events: SentEvent[]): string[] => events.map((e) => e.type);

test.describe('다른 사이트에 넣는 기록 스크립트', () => {
  test('다른 주소의 페이지에서 방문 시작·화면 보기를 스크립트를 받아 온 곳으로 보낸다', async ({ page, baseURL }) => {
    const sent = await openOtherSite(page, baseURL!);

    await expect.poll(() => types(sent.events()), { timeout: 10_000 }).toEqual(expect.arrayContaining(['session_start', 'pageview']));
    expect(sent.urls[0]).toBe(`${baseURL}/api/track`);
    // 사전 확인(OPTIONS) 없이 가도록 단순 요청으로 보낸다.
    expect(sent.contentTypes[0]).toContain('text/plain');
    expect(sent.events().find((e) => e.type === 'pageview')?.path).toBe('/');
  });

  test('주소만 바뀌는 화면 이동(pushState)도 새 화면으로 센다', async ({ page, baseURL }) => {
    const sent = await openOtherSite(page, baseURL!);
    await expect.poll(() => types(sent.events()), { timeout: 10_000 }).toContain('pageview');

    await page.locator('#spa').click();

    await expect.poll(() => sent.events().filter((e) => e.type === 'pageview').map((e) => e.path), { timeout: 10_000 }).toEqual(['/', '/reports/7']);
    const second = sent.events().find((e) => e.type === 'pageview' && e.path === '/reports/7');
    expect(second?.pv).toBe(2);
    // 앞 화면의 머문 시간은 앞 화면 것으로 남는다.
    expect(sent.events().some((e) => e.type === 'page_leave' && e.path === '/' && e.pv === 1)).toBe(true);
  });

  test('누른 버튼의 이름과 자리를 남긴다', async ({ page, baseURL }) => {
    const sent = await openOtherSite(page, baseURL!);
    await expect.poll(() => types(sent.events()), { timeout: 10_000 }).toContain('pageview');

    await page.locator('#buy').click();

    await expect.poll(() => types(sent.events()), { timeout: 10_000 }).toContain('click');
    expect(sent.events().find((e) => e.type === 'click')?.p).toMatchObject({ tag: 'button', label: '구매하기', zone: 'page' });
  });

  test('사이트가 직접 남기는 기록 — window.visit(이름, 값)', async ({ page, baseURL }) => {
    const sent = await openOtherSite(page, baseURL!);
    await expect.poll(() => types(sent.events()), { timeout: 10_000 }).toContain('pageview');

    await page.evaluate(() => (window as unknown as { visit: (name: string, p?: Record<string, unknown>) => void }).visit('signup_done', { plan: 'pro' }));

    await expect.poll(() => types(sent.events()), { timeout: 10_000 }).toContain('custom');
    expect(sent.events().find((e) => e.type === 'custom')?.p).toEqual({ name: 'signup_done', plan: 'pro' });
  });

  test('자동화 브라우저에서는 아무것도 보내지 않는다', async ({ page, baseURL }) => {
    const sent = await openOtherSite(page, baseURL!, { asHuman: false });
    await page.locator('#buy').click();
    await page.waitForTimeout(3000);
    expect(sent.events()).toEqual([]);
  });
});
