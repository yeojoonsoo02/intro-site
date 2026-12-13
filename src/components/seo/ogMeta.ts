// OG/Twitter 카드의 규격·문구와, 페이지 메타데이터에 넣을 이미지 항목.
// next/og(ImageResponse)를 끌어오지 않도록 템플릿과 분리해 둔다 — 모든 페이지가 이 파일을 import한다.
import { OG_PAGES, type OgPagePath } from './ogPages';

export const OG_ALT = '여준수 (Yeo Junsu) — 대학생 개발자 자기소개';
export const OG_SIZE = { width: 1200, height: 630 };
export const OG_CONTENT_TYPE = 'image/png';

// 이미지는 /opengraph-image·/twitter-image 라우트가 그린다(app/opengraph-image.tsx).
// 페이지가 자기 openGraph를 정의하면 상위의 이미지가 사라지므로(얕은 병합), openGraph를
// 정의하는 곳마다 이 값을 함께 넣는다. 예전엔 홈을 뺀 모든 페이지에 og:image가 없었다.
// 그림을 바꾸면 OG_VERSION을 올린다 — 카톡·네이버는 이미지 주소로 캐시해서 주소가 같으면 옛 그림을 계속 보여 준다.
const OG_VERSION = '20261213';
export const OG_IMAGES = [
  { url: `/opengraph-image?v=${OG_VERSION}`, ...OG_SIZE, alt: OG_ALT, type: OG_CONTENT_TYPE },
];
export const TWITTER_IMAGES = [
  { url: `/twitter-image?v=${OG_VERSION}`, ...OG_SIZE, alt: OG_ALT, type: OG_CONTENT_TYPE },
];

// 페이지별 그림(/og/<경로>, app/og/[...path]/route.tsx). 문구는 ogPages.ts 의 표나 Firestore에서만 고른다.
// 페이지 메타데이터에서 openGraph.images 에 images, twitter.images 에 같은 값을 넣는다.
export function ogImagesFor(path: string, title: string): { url: string; width: number; height: number; alt: string; type: string }[] {
  return [
    {
      url: `/og/${path}?v=${OG_VERSION}`,
      ...OG_SIZE,
      alt: `${title} — 여준수`,
      type: OG_CONTENT_TYPE,
    },
  ];
}

/** 표(ogPages.ts)에 있는 페이지의 그림 — 그림 문구와 같은 제목을 alt 로 쓴다 */
export function ogPageImages(path: OgPagePath): ReturnType<typeof ogImagesFor> {
  return ogImagesFor(path, OG_PAGES[path].title);
}
