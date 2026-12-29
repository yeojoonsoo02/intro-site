/**
 * 다른 사이트에 넣는 방문 기록 스크립트를 한 파일로 묶는다: src/embed/tracker.ts → public/t.js
 *
 *   npm run embed:build
 *
 * src/lib/track.ts · pageWatch.ts · siteEvents.ts · embed/tracker.ts 를 고쳤으면 다시 돌려 같이 커밋한다.
 * 안 돌리면 tests/unit/embed-build.spec.ts 가 알려 준다.
 */
import { writeFileSync } from 'node:fs'
import { buildEmbed, EMBED_OUT } from './embedBundle'

buildEmbed().then(
  (code) => {
    writeFileSync(EMBED_OUT, code)
    console.log(`${EMBED_OUT} ${(code.length / 1024).toFixed(1)}KB`)
  },
  (err) => {
    console.error(err instanceof Error ? err.message : err)
    process.exit(1)
  },
)
