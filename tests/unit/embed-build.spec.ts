import { readFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';
import { buildEmbed, EMBED_OUT } from '../../scripts/embedBundle';

// public/t.js 는 묶어서 커밋해 두는 파일이다. 원본을 고치고 다시 묶지 않으면 다른 사이트는 옛 코드를 계속 받는다.
test.describe('다른 사이트용 기록 스크립트 묶음', () => {
  test('커밋된 public/t.js 가 지금 원본을 묶은 것과 같다(다르면 npm run embed:build)', async () => {
    expect(readFileSync(EMBED_OUT, 'utf8')).toBe(await buildEmbed());
  });

  test('React·Next 를 끌고 들어오지 않는다(작게 유지)', async () => {
    const code = await buildEmbed();
    expect(code.length).toBeLessThan(12_000);
    expect(code).not.toContain('react');
  });
});
