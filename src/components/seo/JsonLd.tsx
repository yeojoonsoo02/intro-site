import { safeJsonLd } from '@/lib/seo-utils';
import {
  buildProfilePageSchema,
  type ProfileLang,
} from './schemas/profilePage';
import { buildWebsiteSchema } from './schemas/website';

interface JsonLdProps {
  // 현재 페이지 언어. 미지정 시 루트 콘텐츠 언어(ko)로 폴백.
  lang?: ProfileLang;
}

function Script({ schema }: { schema: object }): JSX.Element {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(schema) }} />;
}

/**
 * 모든 페이지에 들어가는 구조화 데이터 — 사이트 자체(WebSite)뿐이다.
 * 예전엔 홈용 ProfilePage 도 여기서 내보내 /about·/portfolio·404 까지 "이 페이지는 홈의 프로필 페이지"라고 말했다.
 * 페이지가 무엇인지는 각 페이지가 말한다: 홈 = HomeJsonLd, /about = AboutPage, 하위 페이지 = BreadcrumbJsonLd.
 */
export default function JsonLd({ lang = 'ko' }: JsonLdProps): JSX.Element {
  return <Script schema={buildWebsiteSchema(lang)} />;
}

/** 홈(/, /en …) 전용 — 인물 정보를 담은 ProfilePage. */
export function HomeJsonLd({ lang = 'ko' }: JsonLdProps): JSX.Element {
  return <Script schema={buildProfilePageSchema(lang)} />;
}

export interface Crumb {
  name: string;
  /** 절대 주소 */
  url: string;
}

/** 하위 페이지의 경로. 첫 항목은 홈이어야 하고, 마지막 항목이 지금 페이지다. */
export function BreadcrumbJsonLd({ items }: { items: Crumb[] }): JSX.Element {
  return (
    <Script
      schema={{
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: items.map((c, i) => ({
          '@type': 'ListItem',
          position: i + 1,
          name: c.name,
          item: c.url,
        })),
      }}
    />
  );
}
