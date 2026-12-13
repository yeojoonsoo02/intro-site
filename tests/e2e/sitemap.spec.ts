import { test, expect } from '@playwright/test';

// 사이트맵: 9개 언어 홈·소개 + 정적 페이지 + Firestore 프로젝트 상세. 예전엔 상세가 빠져 있었다.
test('사이트맵에 프로젝트 상세가 있고 모든 주소가 200', async ({ request, baseURL }) => {
  const res = await request.get('/sitemap.xml');
  expect(res.status()).toBe(200);
  const xml = await res.text();
  const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);

  expect(locs).toContain('https://yeojoonsoo02.com/portfolio/tollgate-for-jira');
  expect(new Set(locs).size).toBe(locs.length); // 중복 없음
  // 전용 페이지가 있는 프로젝트는 한 번만
  expect(locs.filter((l) => l.endsWith('/portfolio/senior-cat'))).toHaveLength(1);

  for (const loc of locs) {
    const path = new URL(loc).pathname;
    const r = await request.get(new URL(path, baseURL).toString(), { maxRedirects: 0 });
    expect(r.status(), path).toBe(200);
  }
});
