import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { PREFIXED_LANGS } from '@/lib/site';

// 검색엔진·AI 크롤러는 루트(한국어 대표본) 그대로 두어 색인 안정성 유지
const BOTS =
  /bot|crawler|spider|slurp|yeti|googlebot|bingbot|duckduckbot|applebot|claudebot|gptbot|oai-searchbot|perplexitybot|google-extended|amazonbot|bytespider|ccbot|meta-externalagent|anthropic-ai|cohere-ai|diffbot|youbot/i;

// 브라우저 언어 태그(prefix)와 실제 라우트 매핑. 지원 언어는 site.ts가 단일 출처다.
// 1차 언어 한국어는 루트(/)이므로 여기에 없음 — ko 선호 사용자는 루트에 머문다.
// 지역 subtag(en-us, zh-tw, es-419 …)는 기본 언어로 집계한다.
const SUBTAGS: Record<string, string[]> = {
  en: ['en-us', 'en-gb'],
  zh: ['zh-cn', 'zh-tw', 'zh-hk', 'zh-sg'],
  es: ['es-es', 'es-419'],
  fr: ['fr-ca', 'fr-fr'],
  de: ['de-at', 'de-ch'],
  pt: ['pt-br', 'pt-pt'],
  ru: ['ru-ru'],
};
const ROUTE_BY_LANG: Record<string, string> = Object.fromEntries(
  PREFIXED_LANGS.flatMap((lang) => [lang, ...(SUBTAGS[lang] ?? [])].map((tag) => [tag, `/${lang}`])),
);

// 언어 전환 대상 경로. 루트만 처리하면 /about의 로케일판(9개 언어)이 있어도
// 자동으로 뜨지 않아, 직접 URL을 치거나 검색으로 들어오는 사람만 볼 수 있다.
// 값은 "그 언어에서 갈 경로"를 만드는 함수다.
const LOCALIZABLE: Record<string, (route: string) => string> = {
  '/': (route) => route,
  '/about': (route) => `${route}/about`,
};

// 졸업작품 구상 페이지의 짧은 서브도메인(2026-11-04). 루트와 /demo만 해당 페이지로 rewrite하고
// (주소창은 서브도메인 그대로), 그 밖의 페이지 경로는 본 도메인 같은 경로로 보낸다.
// canonical은 각 페이지가 본 도메인 경로로 적어 두어 검색엔진에는 한 주소만 남는다.
// 서브도메인은 Vercel 프로젝트 도메인에도 등록돼 있어야 한다(DNS는 *.yeojoonsoo02.com 와일드카드).
const ROOT_HOST = 'yeojoonsoo02.com';
const SUBDOMAIN_PAGES: Record<string, string> = {
  roommate: 'english-roommate',
  aicheck: 'ai-check',
  oldcat: 'senior-cat',
  radar: 'lonely-radar',
};

function subdomainResponse(req: NextRequest): NextResponse | null {
  const host = (req.headers.get('host') || '').toLowerCase().split(':')[0];
  if (!host.endsWith(`.${ROOT_HOST}`)) return null;
  const id = SUBDOMAIN_PAGES[host.slice(0, -(ROOT_HOST.length + 1))];
  if (!id) return null;

  const { pathname, search } = req.nextUrl;
  if (pathname === '/' || pathname === '/demo') {
    const url = req.nextUrl.clone();
    url.pathname = pathname === '/' ? `/portfolio/${id}` : `/portfolio/${id}/demo`;
    return NextResponse.rewrite(url);
  }
  return NextResponse.redirect(`https://${ROOT_HOST}${pathname}${search}`, 308);
}

// 언어 경로로 보낼 때 ?utm_source= 같은 쿼리를 그대로 들고 간다(유입 출처가 사라지지 않게).
function redirectKeepingQuery(req: NextRequest, pathname: string): NextResponse {
  const url = req.nextUrl.clone();
  url.pathname = pathname;
  return NextResponse.redirect(url);
}

export function proxy(req: NextRequest) {
  const sub = subdomainResponse(req);
  if (sub) return sub;

  const { pathname } = req.nextUrl;

  const buildTarget = LOCALIZABLE[pathname];
  // 전환 대상이 아닌 경로는 그대로 통과
  if (!buildTarget) return NextResponse.next();

  const ua = (req.headers.get('user-agent') || '').toLowerCase();
  if (BOTS.test(ua)) return NextResponse.next();

  // 사용자가 직접 선택한 언어 쿠키가 있으면 최우선 존중
  const cookieLang = req.cookies.get('NEXT_LOCALE')?.value?.toLowerCase();
  if (cookieLang) {
    // 한국어 선호는 루트(한국어 대표본)에 그대로 머문다
    if (cookieLang.startsWith('ko')) return NextResponse.next();
    const route =
      ROUTE_BY_LANG[cookieLang] ?? ROUTE_BY_LANG[cookieLang.split('-')[0]];
    if (route) return redirectKeepingQuery(req, buildTarget(route));
  }

  const accept = req.headers.get('accept-language') || '';
  if (!accept) return NextResponse.next();

  const langs = accept
    .toLowerCase()
    .split(',')
    .map((l) => l.trim().split(';')[0])
    .filter(Boolean);

  for (const lang of langs) {
    if (lang.startsWith('ko')) return NextResponse.next(); // 한국어가 우선이면 루트(ko) 유지
    const full = ROUTE_BY_LANG[lang];
    const prefix = ROUTE_BY_LANG[lang.split('-')[0]];
    const route = full ?? prefix;
    if (route) return redirectKeepingQuery(req, buildTarget(route));
  }

  // 지원하지 않는 언어 → 한국어(루트) 유지
  return NextResponse.next();
}

export const config = {
  // _next 내부, api 내부, 정적 파일 확장자는 제외한 모든 경로에 matcher
  matcher: ['/((?!api|_next/static|_next/image|favicon\\.ico|.*\\.(?:png|jpg|jpeg|gif|svg|webp|avif|ico|txt|xml|json|map|js|css|woff|woff2|pdf|html)$).*)'],
};
