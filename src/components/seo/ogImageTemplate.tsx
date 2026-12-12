import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

import { ImageResponse } from 'next/og';

import { OG_ALT, OG_CONTENT_TYPE, OG_SIZE } from './ogMeta';

// OG/Twitter 카드 공통 그림. opengraph-image / twitter-image 가 함께 쓴다.
// 홈 카드(theme-classic)와 같은 인상으로 맞춘다: 밝은 바탕 · 파란 테두리 고양이 · 호박색 왼쪽 선.
// 카톡은 1200×630 그대로, 네이버 블로그는 좌우를 조금 잘라 보여 주므로 내용은 가운데에 모은다.
export { OG_ALT, OG_CONTENT_TYPE, OG_SIZE };

// 부제는 검증된 사실(직업·소속)만 사용한다. 미검증 키워드는 넣지 않는다.
const ROLE = '대학생 개발자';
const SCHOOL = '광운대 소프트웨어학부';
const LINE = '궁금한 건 AI에게 물어보세요';

// 글꼴은 위 문구 글자만 남긴 Pretendard 조각(OFL, fonts/OFL.txt). 문구를 바꾸면 조각도 다시 만든다:
// uvx --from fonttools pyftsubset Pretendard-Bold.otf --text="<문구 전부>" --unicodes="U+0020-007E" ...
const ASSETS = join(process.cwd(), 'src/components/seo');

const COLOR = {
  paper: '#f9fafb',
  ink: '#171717',
  ink2: '#404040',
  muted: '#5b6a7f',
  accent: '#2563eb',
  rule: '#b45309',
};

export async function renderOgImage(): Promise<ImageResponse> {
  const [bold, medium, cat] = await Promise.all([
    readFile(join(ASSETS, 'fonts/Pretendard-Bold.subset.otf')),
    readFile(join(ASSETS, 'fonts/Pretendard-Medium.subset.otf')),
    readFile(join(process.cwd(), 'public/profile.jpg'), 'base64'),
  ]);

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 72,
          background: COLOR.paper,
          fontFamily: 'Pretendard',
          color: COLOR.ink,
        }}
      >
        <div
          style={{
            width: 280,
            height: 280,
            borderRadius: 9999,
            border: `12px solid ${COLOR.accent}`,
            background: '#ffffff',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            overflow: 'hidden',
            boxShadow: '0 12px 32px rgba(37, 99, 235, 0.18)',
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={`data:image/jpeg;base64,${cat}`}
            width={256}
            height={256}
            alt=""
          />
        </div>

        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <div style={{ display: 'flex', alignItems: 'flex-end', gap: 22 }}>
            <div style={{ fontSize: 112, fontWeight: 700, lineHeight: 1, letterSpacing: -2 }}>
              여준수
            </div>
            <div
              style={{
                fontSize: 40,
                fontWeight: 500,
                color: COLOR.muted,
                paddingBottom: 10,
              }}
            >
              Yeo Junsu
            </div>
          </div>

          <div
            style={{
              marginTop: 26,
              fontSize: 38,
              fontWeight: 500,
              color: COLOR.ink2,
              display: 'flex',
              gap: 16,
            }}
          >
            <span>{ROLE}</span>
            <span style={{ color: COLOR.muted }}>·</span>
            <span>{SCHOOL}</span>
          </div>

          <div
            style={{
              marginTop: 34,
              paddingLeft: 20,
              borderLeft: `5px solid ${COLOR.rule}`,
              fontSize: 30,
              fontWeight: 500,
              color: COLOR.ink2,
            }}
          >
            {LINE}
          </div>

          <div
            style={{
              marginTop: 34,
              fontSize: 30,
              fontWeight: 700,
              color: COLOR.accent,
            }}
          >
            yeojoonsoo02.com
          </div>
        </div>
      </div>
    ),
    {
      ...OG_SIZE,
      fonts: [
        { name: 'Pretendard', data: bold, weight: 700, style: 'normal' },
        { name: 'Pretendard', data: medium, weight: 500, style: 'normal' },
      ],
    },
  );
}
