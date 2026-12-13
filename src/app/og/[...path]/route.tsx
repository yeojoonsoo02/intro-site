import { getPortfolioData } from '@/features/portfolio/portfolioData';
import { renderPageOgImage } from '@/components/seo/ogImageTemplate';
import { isOgPagePath, OG_PAGES, PROJECT_KICKER, type OgPage } from '@/components/seo/ogPages';

// 페이지별 링크 미리보기 그림. /og/about, /og/portfolio/<id> …
// 문구는 주소가 아니라 ogPages.ts 표와 Firestore 프로젝트 제목에서만 고른다(없는 경로는 404).
// 표의 페이지와 지금 있는 프로젝트는 빌드 때 미리 그리고, 10분마다 다시 그린다.
export const revalidate = 600;

type Params = { params: Promise<{ path: string[] }> };

// 자기 정적 페이지가 있는 프로젝트는 표(OG_PAGES)에 따로 있다 — app/(ko)/portfolio/[id]/page.tsx 와 같은 목록.
const DEDICATED = new Set(['english-roommate', 'ai-check', 'senior-cat', 'lonely-radar']);
const PROJECT_ID = /^[a-z0-9-]{1,80}$/;

async function resolvePage(path: string): Promise<OgPage | null> {
  if (isOgPagePath(path)) return OG_PAGES[path];
  const m = /^portfolio\/([^/]+)$/.exec(path);
  if (!m || DEDICATED.has(m[1]) || !PROJECT_ID.test(m[1])) return null;
  const project = (await getPortfolioData('ko'))?.projects.find((p) => p.id === m[1]);
  return project ? { kicker: PROJECT_KICKER, title: project.title } : null;
}

export async function generateStaticParams(): Promise<{ path: string[] }[]> {
  const fixed = Object.keys(OG_PAGES).map((p) => ({ path: p.split('/') }));
  const projects = ((await getPortfolioData('ko'))?.projects ?? [])
    .filter((p) => !DEDICATED.has(p.id) && PROJECT_ID.test(p.id))
    .map((p) => ({ path: ['portfolio', p.id] }));
  return [...fixed, ...projects];
}

export async function GET(_req: Request, { params }: Params): Promise<Response> {
  const { path } = await params;
  const page = await resolvePage(path.join('/'));
  if (!page) return new Response('Not found', { status: 404 });
  return renderPageOgImage(page);
}
