import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

import { ImageResponse } from 'next/og';

import { OG_ALT, OG_CONTENT_TYPE, OG_SIZE } from './ogMeta';
import { fitOgTitle, lineBreakText, TITLE_BOX_WIDTH, TITLE_MAX_LINES, type OgPage } from './ogPages';

// OG/Twitter 카드 그림. 홈 프로필(renderOgImage)과 페이지별(renderPageOgImage) 두 가지.
// 홈 카드(theme-classic)와 같은 인상으로 맞춘다: 밝은 바탕 · 파란 테두리 고양이 · 호박색 왼쪽 선.
// 카톡은 1200×630 그대로, 네이버 블로그는 좌우를 조금 잘라 보여 주므로 내용은 가운데에 모은다.
export { OG_ALT, OG_CONTENT_TYPE, OG_SIZE };

// 부제는 검증된 사실(직업·소속)만 사용한다. 미검증 키워드는 넣지 않는다.
const ROLE = '대학생 개발자';
const SCHOOL = '광운대 소프트웨어학부';
const LINE = '궁금한 건 AI에게 물어보세요';

// 글꼴(OFL, fonts/OFL-*.txt)
// - Pretendard-Bold.otf: 전체 글자. 프로젝트 제목이 Firestore에서 오므로 자르지 않는다.
// - Pretendard-Medium.subset.otf: 고정 문구(ROLE·SCHOOL·LINE·이름·주소)와 ASCII만. 고정 문구를 바꾸면 다시 자른다:
//   uvx --from fonttools pyftsubset Pretendard-Medium.otf --text="<고정 문구>" --unicodes="U+0020-007E" --layout-features='*'
// - NotoSansSC-Bold.subset.ttf: /ja/about·/zh/about 제목의 한자·가나만(ogPages.ts). 그 문구를 바꾸면 다시 받는다.
const ASSETS = join(process.cwd(), 'src/components/seo');

const COLOR = {
  paper: '#f9fafb',
  ink: '#171717',
  ink2: '#404040',
  muted: '#5b6a7f',
  accent: '#2563eb',
  rule: '#b45309',
};

interface Assets {
  bold: Buffer;
  medium: Buffer;
  cjk: Buffer;
  cat: string;
}

let assetsPromise: Promise<Assets> | null = null;

function loadAssets(): Promise<Assets> {
  assetsPromise ??= Promise.all([
    readFile(join(ASSETS, 'fonts/Pretendard-Bold.otf')),
    readFile(join(ASSETS, 'fonts/Pretendard-Medium.subset.otf')),
    readFile(join(ASSETS, 'fonts/NotoSansSC-Bold.subset.ttf')),
    readFile(join(process.cwd(), 'public/profile.jpg'), 'base64'),
  ]).then(([bold, medium, cjk, cat]) => ({ bold, medium, cjk, cat }));
  return assetsPromise;
}

function fontsOf(a: Assets): NonNullable<ConstructorParameters<typeof ImageResponse>[1]>['fonts'] {
  return [
    { name: 'Pretendard', data: a.bold, weight: 700, style: 'normal' },
    { name: 'Pretendard', data: a.medium, weight: 500, style: 'normal' },
    // 한자·가나는 Pretendard에 없어 여기로 넘어간다
    { name: 'Noto Sans SC', data: a.cjk, weight: 700, style: 'normal' },
  ];
}

function CatAvatar({ cat, size, ring }: { cat: string; size: number; ring: number }): JSX.Element {
  return (
    <div
      style={{
        width: size,
        height: size,
        borderRadius: 9999,
        border: `${ring}px solid ${COLOR.accent}`,
        background: '#ffffff',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
        flexShrink: 0,
      }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`data:image/jpeg;base64,${cat}`} width={size - ring * 2} height={size - ring * 2} alt="" />
    </div>
  );
}

export async function renderOgImage(): Promise<ImageResponse> {
  const assets = await loadAssets();
  const { cat } = assets;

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
          fontFamily: 'Pretendard, "Noto Sans SC"',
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
      fonts: fontsOf(assets),
    },
  );
}

/** 페이지별 그림: 페이지 종류(kicker) + 큰 제목 + 아래 줄에 고양이·이름·주소. */
export async function renderPageOgImage(page: OgPage): Promise<ImageResponse> {
  const assets = await loadAssets();
  const title = fitOgTitle(page.title);

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: '84px 120px 72px',
          background: COLOR.paper,
          fontFamily: 'Pretendard, "Noto Sans SC"',
          color: COLOR.ink,
        }}
      >
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            paddingLeft: 32,
            borderLeft: `6px solid ${COLOR.rule}`,
          }}
        >
          <div style={{ fontSize: 32, fontWeight: 700, color: COLOR.accent }}>{page.kicker}</div>
          <div
            style={{
              display: 'block',
              marginTop: 18,
              width: TITLE_BOX_WIDTH,
              fontSize: title.fontSize,
              fontWeight: 700,
              lineHeight: 1.22,
              letterSpacing: -1,
              lineClamp: TITLE_MAX_LINES,
              overflow: 'hidden',
            }}
          >
            {lineBreakText(title.text)}
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 22 }}>
          <CatAvatar cat={assets.cat} size={84} ring={5} />
          <div style={{ fontSize: 34, fontWeight: 700 }}>여준수</div>
          <div style={{ fontSize: 30, fontWeight: 500, color: COLOR.muted }}>·</div>
          <div style={{ fontSize: 30, fontWeight: 500, color: COLOR.accent }}>yeojoonsoo02.com</div>
        </div>
      </div>
    ),
    { ...OG_SIZE, fonts: fontsOf(assets) },
  );
}
