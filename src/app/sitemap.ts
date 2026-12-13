import type { MetadataRoute } from 'next';
import { SITE_MODIFIED } from '@/components/seo/schemas/constants';
import { getPortfolioData } from '@/features/portfolio/portfolioData';
import { hreflangFor, LANGS, langUrl, PROFILE_IMAGE, SITE_URL } from '@/lib/site';

// 실제 콘텐츠 변경 시각(SITE_MODIFIED 단일 소스)을 lastModified로 사용.
// 빌드시각(new Date())을 쓰면 콘텐츠 무변경 배포에도 갱신돼 거짓 신선도 신호가 된다.
const LAST_MOD = new Date(SITE_MODIFIED);

// 프로젝트 상세(/portfolio/<id>)가 Firestore에서 오므로 10분마다 다시 만든다(페이지와 같은 주기).
export const revalidate = 600;

// 자기 정적 페이지가 있어 아래 statics 에 따로 적은 프로젝트 — app/(ko)/portfolio/[id]/page.tsx 와 같은 목록
const DEDICATED = new Set(['english-roommate', 'ai-check', 'senior-cat', 'lonely-radar']);

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  // 홈: 루트(/)가 한국어 대표본, 나머지 8개 언어는 /{lang}. hreflang으로 서로 연결해 중복 색인을 막는다.
  const homes: MetadataRoute.Sitemap = LANGS.map((lang) => ({
    url: langUrl(lang),
    lastModified: LAST_MOD,
    changeFrequency: lang === 'ko' ? 'weekly' : 'monthly',
    priority: lang === 'ko' ? 1.0 : lang === 'en' ? 0.7 : 0.6,
    ...(lang === 'ko' ? { images: [PROFILE_IMAGE] } : {}),
    alternates: { languages: hreflangFor() },
  }));

  const abouts: MetadataRoute.Sitemap = LANGS.map((lang) => ({
    url: langUrl(lang, 'about'),
    lastModified: LAST_MOD,
    changeFrequency: 'monthly',
    priority: lang === 'ko' ? 0.95 : 0.6,
    ...(lang === 'ko' ? { images: [PROFILE_IMAGE] } : {}),
    alternates: { languages: hreflangFor('about') },
  }));

  const statics: MetadataRoute.Sitemap = [
    { url: `${SITE_URL}/journey`, lastModified: LAST_MOD, changeFrequency: 'monthly', priority: 0.85, images: [PROFILE_IMAGE] },
    { url: `${SITE_URL}/portfolio`, lastModified: LAST_MOD, changeFrequency: 'weekly', priority: 0.8 },
    { url: `${SITE_URL}/portfolio/english-roommate`, lastModified: LAST_MOD, changeFrequency: 'monthly', priority: 0.7 },
    { url: `${SITE_URL}/portfolio/english-roommate/demo`, lastModified: LAST_MOD, changeFrequency: 'monthly', priority: 0.5 },
    { url: `${SITE_URL}/portfolio/ai-check`, lastModified: LAST_MOD, changeFrequency: 'monthly', priority: 0.7 },
    { url: `${SITE_URL}/portfolio/ai-check/demo`, lastModified: LAST_MOD, changeFrequency: 'monthly', priority: 0.5 },
    { url: `${SITE_URL}/portfolio/senior-cat`, lastModified: LAST_MOD, changeFrequency: 'monthly', priority: 0.7 },
    { url: `${SITE_URL}/portfolio/senior-cat/demo`, lastModified: LAST_MOD, changeFrequency: 'monthly', priority: 0.5 },
    { url: `${SITE_URL}/portfolio/lonely-radar`, lastModified: LAST_MOD, changeFrequency: 'monthly', priority: 0.7 },
    { url: `${SITE_URL}/portfolio/lonely-radar/demo`, lastModified: LAST_MOD, changeFrequency: 'monthly', priority: 0.5 },
  ];

  // 프로젝트 상세는 자기 canonical·본문을 서버 HTML에 싣는 색인 대상이다(예전엔 사이트맵에 없었다).
  // 끝난(archived) 프로젝트는 우선순위만 낮춘다. Firestore를 못 읽으면 빠진 채로 낸다.
  const projects: MetadataRoute.Sitemap = ((await getPortfolioData('ko'))?.projects ?? [])
    .filter((p) => !DEDICATED.has(p.id))
    .map((p) => ({
      url: `${SITE_URL}/portfolio/${p.id}`,
      lastModified: LAST_MOD,
      changeFrequency: 'monthly',
      priority: p.status === 'archived' ? 0.4 : 0.6,
    }));

  return [...homes, ...abouts, ...statics, ...projects];
}
