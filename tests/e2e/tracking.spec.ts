import { test, expect, type Page } from '@playwright/test';

// 방문 기록: 브라우저가 /api/track 으로 무엇을 보내는지 본다. 서버로는 가지 않는다(가짜 응답) —
// 시험이 운영 기록에 섞이지 않게. 채팅 답도 가짜라 모델을 부르지 않는다.

test.use({ locale: 'ko-KR' });

interface SentEvent {
  type: string;
  path: string;
  pv: number;
  p: Record<string, string | number | boolean>;
}
interface Sent {
  sid: string;
  vid: string;
  events: SentEvent[];
}

async function capture(page: Page, opts: { asHuman?: boolean } = {}): Promise<{ batches: Sent[]; events: () => SentEvent[]; chatBodies: Array<Record<string, unknown>> }> {
  const batches: Sent[] = [];
  const chatBodies: Array<Record<string, unknown>> = [];
  if (opts.asHuman !== false) {
    // 자동화 브라우저는 기록에서 빠진다. 사람 브라우저처럼 보이게 해야 보내는 내용을 볼 수 있다.
    await page.addInitScript(() => {
      Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false });
    });
  }
  await page.route('**/api/track', async (route) => {
    batches.push(route.request().postDataJSON() as Sent);
    await route.fulfill({ status: 204 });
  });
  await page.route('**/api/visits', (route) => route.fulfill({ json: { count: 1, counted: false } }));
  await page.route('**/api/gemini', async (route) => {
    chatBodies.push(route.request().postDataJSON() as Record<string, unknown>);
    await route.fulfill({
      status: 200,
      contentType: 'text/plain; charset=utf-8',
      headers: { 'X-RateLimit-Remaining': '29' },
      body: '시험용 답이야.',
    });
  });
  return { batches, events: () => batches.flatMap((b) => b.events), chatBodies };
}

const types = (events: SentEvent[]): string[] => events.map((e) => e.type);

test.describe('방문 기록 보내기', () => {
  test('첫 화면에서 방문 시작과 화면 보기를 보낸다', async ({ page }) => {
    const sent = await capture(page);

    await page.goto('/');

    await expect.poll(() => types(sent.events()), { timeout: 10_000 }).toEqual(expect.arrayContaining(['session_start', 'pageview']));
    const start = sent.events().find((e) => e.type === 'session_start');
    expect(start?.p).toMatchObject({ refKind: 'direct', returning: false });
    expect(start?.p.vw).toBeGreaterThan(0);
    expect(sent.events().find((e) => e.type === 'pageview')).toMatchObject({ path: '/', pv: 1 });
    expect(sent.batches[0].sid).toMatch(/^[a-z0-9]{8,32}$/);
  });

  test('채팅을 열어 추천 질문을 누르면 어디서 열었는지·무엇을 눌렀는지·답이 왔는지 남는다', async ({ page }) => {
    const sent = await capture(page);
    await page.goto('/');

    await page.getByRole('button', { name: 'AI 준수와 대화하기' }).first().click();
    await page.getByRole('button', { name: '무슨 프로젝트 하고 있어?' }).click();
    await expect(page.getByText('시험용 답이야.')).toBeVisible();

    await expect.poll(() => types(sent.events()), { timeout: 10_000 }).toEqual(expect.arrayContaining(['chat_open', 'chat_send', 'chat_reply']));
    const events = sent.events();
    expect(events.find((e) => e.type === 'chat_open')?.p).toMatchObject({ src: 'home_cta' });
    expect(events.find((e) => e.type === 'chat_send')?.p).toMatchObject({ via: 'chip', chip: 'suggestQ1', turn: 1 });
    expect(events.find((e) => e.type === 'chat_reply')?.p).toMatchObject({ ok: true });
    // 채팅 로그와 방문 기록을 잇는 세션 번호가 질문과 함께 간다.
    expect(sent.chatBodies[0].sid).toBe(sent.batches[0].sid);
  });

  test('직접 친 질문은 글 내용 없이 길이만 남긴다', async ({ page }) => {
    const sent = await capture(page);
    await page.goto('/');
    await page.getByRole('button', { name: 'AI 준수와 대화하기' }).first().click();

    await page.getByRole('textbox', { name: 'AI에게 질문하세요' }).fill('비밀 질문이야');
    await page.keyboard.press('Enter');

    await expect.poll(() => types(sent.events()), { timeout: 10_000 }).toContain('chat_send');
    const send = sent.events().find((e) => e.type === 'chat_send');
    expect(send?.p).toMatchObject({ via: 'typed', len: 7 });
    expect(JSON.stringify(sent.batches)).not.toContain('비밀 질문');
  });

  test('다른 화면으로 가면 머문 시간·스크롤과 누른 링크를 남긴다', async ({ page }) => {
    const sent = await capture(page);
    await page.goto('/portfolio');
    await expect.poll(() => types(sent.events()), { timeout: 10_000 }).toContain('pageview');

    await page.getByRole('link', { name: /자세히 보기/ }).first().click();
    await page.waitForURL(/\/portfolio\/.+/);

    await expect.poll(() => sent.events().filter((e) => e.type === 'pageview').length, { timeout: 10_000 }).toBe(2);
    const events = sent.events();
    const leave = events.find((e) => e.type === 'page_leave' && e.path === '/portfolio');
    expect(leave?.pv).toBe(1);
    expect(leave?.p.ms).toBeGreaterThan(0);
    expect(leave?.p.scroll).toBeGreaterThan(0);
    expect(events.find((e) => e.type === 'click')?.p).toMatchObject({ tag: 'a' });
    expect(events.filter((e) => e.type === 'pageview')[1]).toMatchObject({ pv: 2 });
    // 화면을 옮겨도 방문 시작은 한 번뿐이다.
    expect(events.filter((e) => e.type === 'session_start')).toHaveLength(1);
  });

  test('추적 거부 신호(GPC)를 켠 브라우저는 아무것도 보내지 않는다', async ({ page }) => {
    const sent = await capture(page);
    await page.addInitScript(() => {
      Object.defineProperty(Navigator.prototype, 'globalPrivacyControl', { get: () => true });
    });

    await page.goto('/');
    await page.getByRole('button', { name: 'AI 준수와 대화하기' }).first().click();
    await page.waitForTimeout(5500);

    expect(sent.batches).toHaveLength(0);
  });

  test('자동화 브라우저는 아무것도 보내지 않는다', async ({ page }) => {
    const sent = await capture(page, { asHuman: false });

    await page.goto('/');
    await page.waitForTimeout(5500);

    expect(sent.batches).toHaveLength(0);
  });

  test('?own=1 로 표시한 내 기기는 기록에 내 것이라고 적는다', async ({ page }) => {
    const sent = await capture(page);

    await page.goto('/?own=1');

    await expect.poll(() => sent.batches.length, { timeout: 10_000 }).toBeGreaterThan(0);
    expect((sent.batches[0] as Sent & { own?: boolean }).own).toBe(true);
  });
});
