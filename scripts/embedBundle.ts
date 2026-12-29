import { build } from 'esbuild'

export const EMBED_ENTRY = 'src/embed/tracker.ts'
export const EMBED_OUT = 'public/t.js'

/** 기록 스크립트를 브라우저가 바로 읽는 한 파일(IIFE)로 묶어 글자로 돌려준다. */
export async function buildEmbed(): Promise<string> {
  const result = await build({
    entryPoints: [EMBED_ENTRY],
    bundle: true,
    minify: true,
    format: 'iife',
    target: ['es2019'],
    legalComments: 'none',
    write: false,
    banner: { js: '/* 방문 기록 — 본 화면·머문 시간·누른 것만 남긴다. 입력한 글·IP 는 남기지 않는다. 추적 거부 신호(GPC·DNT)를 켜면 꺼진다. */' },
  })
  return result.outputFiles[0].text
}
