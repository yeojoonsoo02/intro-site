import { test, expect } from '@playwright/test';
import { buildStats, siteTotals, eventsOfSite, type StoredEvent, type ChatLogRow } from '@/lib/siteStats';

// 쌓인 방문 기록 → 통계. 세션 둘(방문자 A: 홈→포트폴리오→채팅, 방문자 B: 홈만 보고 나감)과 내 기기 한 번.

const T0 = Date.UTC(2026, 11, 29, 16, 0, 0); // 한국 시각 12-30 01:00 — 날짜는 한국 날짜로 끊는다
let seq = 0;
const ev = (sid: string, vid: string, type: StoredEvent['type'], path: string, sec: number, pv: number, p: StoredEvent['p'] = {}, own = false): StoredEvent => ({
  sid, vid, own, type, path, lang: 'ko', t: T0 + sec * 1000, at: T0 + sec * 1000, seq: seq++, pv, p, c: 'KR', d: 'mobile',
});

const events: StoredEvent[] = [
  // A: 인스타에서 와서 홈 20초(스크롤 60%) → 포트폴리오 → 채팅 열고 추천 질문 하나, 직접 하나
  ev('sessionaaaa1', 'visitoraaaa1', 'session_start', '/', 0, 1, { refKind: 'social', refHost: 'l.instagram.com', returning: false, vw: 390, vh: 844 }),
  ev('sessionaaaa1', 'visitoraaaa1', 'pageview', '/', 0, 1),
  ev('sessionaaaa1', 'visitoraaaa1', 'page_leave', '/', 8, 1, { ms: 8000, scroll: 30 }),
  ev('sessionaaaa1', 'visitoraaaa1', 'page_leave', '/', 20, 1, { ms: 20000, scroll: 60 }),
  ev('sessionaaaa1', 'visitoraaaa1', 'click', '/', 19, 1, { label: '포트폴리오', href: '/portfolio', zone: 'menu' }),
  ev('sessionaaaa1', 'visitoraaaa1', 'pageview', '/portfolio', 20, 2),
  ev('sessionaaaa1', 'visitoraaaa1', 'chat_banner_show', '/portfolio', 30, 2),
  ev('sessionaaaa1', 'visitoraaaa1', 'chat_open', '/portfolio', 32, 2, { src: 'banner' }),
  ev('sessionaaaa1', 'visitoraaaa1', 'chat_send', '/portfolio', 35, 2, { via: 'chip', chip: 'suggestQ4', turn: 1 }),
  ev('sessionaaaa1', 'visitoraaaa1', 'chat_reply', '/portfolio', 38, 2, { ms: 3000, ok: true }),
  ev('sessionaaaa1', 'visitoraaaa1', 'chat_send', '/portfolio', 50, 2, { via: 'typed', turn: 2 }),
  ev('sessionaaaa1', 'visitoraaaa1', 'chat_reply', '/portfolio', 55, 2, { ms: 5000, ok: true }),
  ev('sessionaaaa1', 'visitoraaaa1', 'page_leave', '/portfolio', 70, 2, { ms: 50000, scroll: 40 }),
  // B: 직접 들어와 홈 5초 보고 나감
  ev('sessionbbbb1', 'visitorbbbb1', 'session_start', '/', 100, 1, { refKind: 'direct', refHost: '', returning: true }),
  ev('sessionbbbb1', 'visitorbbbb1', 'pageview', '/', 100, 1),
  ev('sessionbbbb1', 'visitorbbbb1', 'page_leave', '/', 105, 1, { ms: 5000, scroll: 0 }),
  // 내 기기
  ev('sessionmine1', 'visitormine1', 'session_start', '/', 200, 1, { refKind: 'direct', refHost: '' }, true),
  ev('sessionmine1', 'visitormine1', 'pageview', '/', 200, 1, {}, true),
  ev('sessionmine1', 'visitormine1', 'chat_open', '/', 201, 1, { src: 'home_cta' }, true),
];

const chats: ChatLogRow[] = [
  { sid: 'sessionaaaa1', at: T0 + 38_000, q: '요즘 뭐 하고 지내?', a: '학교 다녀' },
  { sid: 'sessionaaaa1', at: T0 + 55_000, q: '지금 어디야?', a: '도서관', unanswered: false },
  { at: T0 + 60_000, q: '세션 번호 없는 옛 기록', a: '...' },
];

test.describe('방문 통계', () => {
  const s = buildStats(events, chats);

  test('내 기기는 기본으로 뺀다', () => {
    expect(s.totals.sessions).toBe(2);
    expect(s.totals.visitors).toBe(2);
    expect(buildStats(events, chats, { includeOwn: true }).totals.sessions).toBe(3);
  });

  test('화면 수·재방문·한 화면만 보고 나간 세션을 센다', () => {
    expect(s.totals.pageviews).toBe(3);
    expect(s.totals.returningVisitors).toBe(1);
    expect(s.totals.singlePageSessions).toBe(1);
  });

  test('머문 시간·스크롤은 같은 화면의 마지막(가장 큰) 값으로 잡는다', () => {
    const home = s.pages.find((p) => p.path === '/');
    expect(home).toMatchObject({ views: 2, entries: 2, exits: 1, avgMs: 12500, avgScroll: 30 });
    expect(s.pages.find((p) => p.path === '/portfolio')).toMatchObject({ views: 1, exits: 1, avgMs: 50000 });
  });

  test('화면 사이 이동을 센다', () => {
    expect(s.flows).toEqual([{ from: '/', to: '/portfolio', count: 1 }]);
  });

  test('어디서 왔는지를 세션 수로 모은다', () => {
    expect(s.sources).toEqual([
      { kind: 'direct', host: '', sessions: 1 },
      { kind: 'social', host: 'l.instagram.com', sessions: 1 },
    ]);
  });

  test('채팅 깔때기 — 초대 봄 → 엶 → 보냄 → 두 번 이상', () => {
    expect(s.chat).toMatchObject({
      bannerShown: 1,
      opened: 1,
      sent: 1,
      sentTwice: 1,
      questions: 2,
      viaChip: 1,
      viaTyped: 1,
      replyMedianMs: 4000,
      errors: 0,
    });
    expect(s.chat.openBySrc).toEqual({ banner: 1 });
    expect(s.chat.chips).toEqual([{ chip: 'suggestQ4', count: 1 }]);
  });

  test('채팅을 어느 화면에서, 들어온 지 얼마 만에 열었는지 본다', () => {
    expect(s.chat.openByPath).toEqual([{ path: '/portfolio', sessions: 1 }]);
    expect(s.chat.openAfterMedianMs).toBe(32_000);
  });

  test('모델이 답하지 못해 대체 문장이 나간 대화를 센다', () => {
    const failed = buildStats(events, [...chats, { sid: 'sessionaaaa1', at: T0 + 56_000, q: '하나 더', a: '대답하기 어렵네', failed: true }]);
    expect(failed.chat.modelFailures).toBe(1);
    expect(s.chat.modelFailures).toBe(0);
  });

  test('누른 것을 이름별로 모은다', () => {
    expect(s.clicks[0]).toMatchObject({ label: '포트폴리오', zone: 'menu', href: '/portfolio', count: 1 });
  });

  test('세션마다 본 화면 순서와 나눈 대화를 붙인다', () => {
    const a = s.sessions.find((x) => x.sid === 'sessionaaaa1');
    expect(a?.pages.map((p) => p.path)).toEqual(['/', '/portfolio']);
    expect(a?.durationMs).toBe(70_000);
    expect(a?.chats.map((c) => c.q)).toEqual(['요즘 뭐 하고 지내?', '지금 어디야?']);
    expect(a?.source).toEqual({ kind: 'social', host: 'l.instagram.com' });
  });

  test('날짜는 한국 날짜로 끊는다', () => {
    expect(s.daily).toEqual([{ date: '2026-12-30', visitors: 2, sessions: 2, pageviews: 3, chatOpens: 1, questions: 2 }]);
  });

  test('기록이 하나도 없어도 0으로 채운 결과를 준다', () => {
    const empty = buildStats([], []);
    expect(empty.totals).toMatchObject({ sessions: 0, visitors: 0, pageviews: 0 });
    expect(empty.chat.replyMedianMs).toBeNull();
    expect(empty.chat.openAfterMedianMs).toBeNull();
    expect(empty.chat.openByPath).toEqual([]);
    expect(empty.sessions).toEqual([]);
  });
});

test.describe('여러 사이트의 기록', () => {
  const at = (site: string | undefined, e: StoredEvent): StoredEvent => (site ? { ...e, site } : e);
  const mixed: StoredEvent[] = [
    // 소개 사이트: 사이트 이름이 붙기 전의 옛 기록(이름 없음)과 새 기록
    at(undefined, ev('sessionold01', 'visitorold01', 'session_start', '/', 0, 1, { refKind: 'direct', refHost: '' })),
    at(undefined, ev('sessionold01', 'visitorold01', 'pageview', '/', 0, 1)),
    at('yeojoonsoo02.com', ev('sessionnew01', 'visitornew01', 'pageview', '/about', 10, 1)),
    // 가게 마케팅 사이트: 방문자 한 명이 두 번, 내 기기 한 번
    at('gage.yeojoonsoo02.com', ev('sessiongage1', 'visitorgage1', 'pageview', '/', 20, 1)),
    at('gage.yeojoonsoo02.com', ev('sessiongage1', 'visitorgage1', 'pageview', '/reports', 25, 2)),
    at('gage.yeojoonsoo02.com', ev('sessiongage1', 'visitorgage1', 'custom', '/reports', 26, 2, { name: 'report_made' })),
    at('gage.yeojoonsoo02.com', ev('sessiongage2', 'visitorgage1', 'pageview', '/', 4000, 1)),
    at('gage.yeojoonsoo02.com', ev('sessiongage2', 'visitorgage1', 'custom', '/', 4001, 1, { name: 'report_made' })),
    at('gage.yeojoonsoo02.com', ev('sessiongage2', 'visitorgage1', 'custom', '/', 4002, 1, { name: 'reply_copied' })),
    at('gage.yeojoonsoo02.com', ev('sessiongage9', 'visitormine9', 'pageview', '/', 30, 1, {}, true)),
  ];

  test('사이트별 방문자·방문·화면 수를 센다 — 이름 없는 옛 기록은 소개 사이트 것', () => {
    expect(siteTotals(mixed)).toEqual([
      { site: 'gage.yeojoonsoo02.com', visitors: 1, sessions: 2, pageviews: 3 },
      { site: 'yeojoonsoo02.com', visitors: 2, sessions: 2, pageviews: 2 },
    ]);
  });

  test('내 기기를 포함해 셀 수도 있다', () => {
    expect(siteTotals(mixed, { includeOwn: true })[0]).toEqual({ site: 'gage.yeojoonsoo02.com', visitors: 2, sessions: 3, pageviews: 4 });
  });

  test('한 사이트의 기록만 골라 낸다', () => {
    expect(eventsOfSite(mixed, 'gage.yeojoonsoo02.com')).toHaveLength(7);
    expect(eventsOfSite(mixed, 'yeojoonsoo02.com')).toHaveLength(3);
    expect(eventsOfSite(mixed, 'nowhere.example')).toHaveLength(0);
  });

  test('직접 남긴 기록을 이름별로 모은다', () => {
    const gage = buildStats(eventsOfSite(mixed, 'gage.yeojoonsoo02.com'), []);
    expect(gage.customs).toEqual([
      { name: 'report_made', count: 2, sessions: 2 },
      { name: 'reply_copied', count: 1, sessions: 1 },
    ]);
    expect(buildStats([], []).customs).toEqual([]);
  });
});
