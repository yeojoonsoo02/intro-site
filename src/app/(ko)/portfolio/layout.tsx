import type { Metadata } from 'next';
import { SITE_URL } from '@/lib/site';
import { ogPageImages } from '@/components/seo/ogMeta';

const URL = `${SITE_URL}/portfolio`;

const OG_PAGE_IMAGES = ogPageImages('portfolio');

export const metadata: Metadata = {
  // root layout의 title.template('%s | 여준수') 중복 적용을 차단
  title: { absolute: '포트폴리오 | 여준수' },
  description: '여준수의 프로젝트, 기술 스택, 경력을 확인할 수 있는 포트폴리오 페이지입니다.',
  alternates: {
    canonical: URL,
  },
  openGraph: {
    title: '포트폴리오 | 여준수',
    description: '여준수의 프로젝트, 기술 스택, 경력을 확인할 수 있는 포트폴리오 페이지입니다.',
    url: URL,
    siteName: '여준수 자기소개',
    locale: 'ko_KR',
    type: 'profile',
    images: OG_PAGE_IMAGES,
  },
  twitter: {
    card: 'summary_large_image',
    title: '포트폴리오 | 여준수',
    description: '여준수의 프로젝트, 기술 스택, 경력을 확인할 수 있는 포트폴리오 페이지입니다.',
    images: OG_PAGE_IMAGES,
  },
};

export default function PortfolioLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
