import { test, expect } from '@playwright/test';
import { sanitizeBatch, deviceFromUa, refSource, visitRef } from '@/lib/siteEvents';

// 방문 기록(/api/track)이 받는 묶음을 걸러 내는 규칙. 공개된 쓰기 통로라 정해 둔 모양만 저장한다.

const NOW = 1_800_000_000_000;
const ok = { sid: 'abcd1234efgh', vid: 'vvvv1111wwww', events: [{ type: 'pageview', path: '/about', lang: 'ko', t: NOW - 1000, seq: 1, pv: 1, p: { ref: 'direct' } }] };

test.describe('방문 기록 걸러 내기', () => {
  test('정상 묶음은 그대로 통과한다', () => {
    expect(sanitizeBatch(ok, NOW)).toEqual({
      sid: 'abcd1234efgh',
      vid: 'vvvv1111wwww',
      own: false,
      events: [{ type: 'pageview', path: '/about', lang: 'ko', t: NOW - 1000, seq: 1, pv: 1, p: { ref: 'direct' } }],
    });
  });

  test('세션 번호가 정해 둔 모양이 아니면 묶음을 버린다', () => {
    expect(sanitizeBatch({ ...ok, sid: '../etc' }, NOW)).toBeNull();
    expect(sanitizeBatch({ ...ok, vid: 123 }, NOW)).toBeNull();
    expect(sanitizeBatch('x', NOW)).toBeNull();
  });

  test('모르는 종류의 기록은 빼고, 남는 게 없으면 묶음을 버린다', () => {
    const mixed = { ...ok, events: [{ ...ok.events[0], type: 'drop_table' }, ok.events[0]] };
    expect(sanitizeBatch(mixed, NOW)?.events).toHaveLength(1);
    expect(sanitizeBatch({ ...ok, events: [{ ...ok.events[0], type: 'drop_table' }] }, NOW)).toBeNull();
  });

  test('한 묶음은 30개까지만 받는다', () => {
    const many = { ...ok, events: Array.from({ length: 80 }, (_, i) => ({ ...ok.events[0], seq: i })) };
    expect(sanitizeBatch(many, NOW)?.events).toHaveLength(30);
  });

  test('긴 글자는 자르고, 글자·숫자·참거짓이 아닌 값은 버린다', () => {
    const e = { ...ok.events[0], p: { label: 'a'.repeat(500), n: 3, yes: true, obj: { a: 1 }, arr: [1], nan: Number.NaN, 'bad key': 'x' } };
    const p = sanitizeBatch({ ...ok, events: [e] }, NOW)?.events[0].p;
    expect(p).toEqual({ label: 'a'.repeat(200), n: 3, yes: true });
  });

  test('경로가 /로 시작하지 않으면 그 기록은 뺀다', () => {
    expect(sanitizeBatch({ ...ok, events: [{ ...ok.events[0], path: 'https://evil.example' }] }, NOW)).toBeNull();
  });

  test('시계가 틀린 기기의 시각은 서버 시각으로 바꾼다', () => {
    const e = { ...ok.events[0], t: NOW - 10 * 24 * 3600_000 };
    expect(sanitizeBatch({ ...ok, events: [e] }, NOW)?.events[0].t).toBe(NOW);
  });

  test('내 기기 표시는 true일 때만 켠다', () => {
    expect(sanitizeBatch({ ...ok, own: true }, NOW)?.own).toBe(true);
    expect(sanitizeBatch({ ...ok, own: 'yes' }, NOW)?.own).toBe(false);
  });
});

test.describe('기기 읽기', () => {
  test('아이폰 사파리', () => {
    expect(deviceFromUa('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1')).toEqual({ device: 'mobile', os: 'iOS', browser: 'Safari' });
  });
  test('갤럭시 카카오톡 인앱', () => {
    expect(deviceFromUa('Mozilla/5.0 (Linux; Android 14; SM-S921N) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36 KAKAOTALK 11.2.0')).toEqual({ device: 'mobile', os: 'Android', browser: 'KakaoTalk' });
  });
  test('맥 크롬', () => {
    expect(deviceFromUa('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36')).toEqual({ device: 'desktop', os: 'macOS', browser: 'Chrome' });
  });
  test('인스타그램 인앱', () => {
    expect(deviceFromUa('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 350.0').browser).toBe('Instagram');
  });
});

test.describe('어디서 왔는지', () => {
  const self = 'yeojoonsoo02.com';
  test('비어 있으면 직접 방문', () => {
    expect(refSource('', self)).toEqual({ kind: 'direct', host: '' });
  });
  test('같은 사이트(하위 도메인 포함)는 내부', () => {
    expect(refSource('https://project.yeojoonsoo02.com/x', self).kind).toBe('internal');
  });
  test('검색', () => {
    expect(refSource('https://search.naver.com/search.naver?query=x', self)).toEqual({ kind: 'search', host: 'search.naver.com' });
    expect(refSource('https://www.google.com/', self).kind).toBe('search');
  });
  test('SNS', () => {
    expect(refSource('https://l.instagram.com/?u=x', self).kind).toBe('social');
    expect(refSource('https://github.com/chatgptkrguide', self).kind).toBe('social');
    expect(refSource('https://blog.naver.com/yeo', self).kind).toBe('social');
  });
  test('그 밖의 사이트', () => {
    expect(refSource('https://example.org/a', self)).toEqual({ kind: 'other', host: 'example.org' });
  });
  test('주소가 아니면 직접 방문으로 본다', () => {
    expect(refSource('not a url', self).kind).toBe('direct');
  });
});

test.describe('채팅 요청에 실려 온 세션 번호', () => {
  test('정해 둔 모양이면 받는다', () => {
    expect(visitRef({ sid: 'abcd1234efgh', own: true, message: 'hi' })).toEqual({ sid: 'abcd1234efgh', own: true });
    expect(visitRef({ sid: 'abcd1234efgh' })).toEqual({ sid: 'abcd1234efgh', own: false });
  });
  test('없거나 이상한 값이면 버린다', () => {
    expect(visitRef({ message: 'hi' })).toBeNull();
    expect(visitRef({ sid: 'a/b' })).toBeNull();
    expect(visitRef({ sid: { $gt: '' } })).toBeNull();
    expect(visitRef(null)).toBeNull();
  });
});
