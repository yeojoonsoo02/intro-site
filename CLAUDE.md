# intro-site

개인 소개 사이트. 다국어 랜딩 + 포트폴리오/여정 + **Gemini 챗봇(RAG)** + 방문자 수 집계.

> `README.md`는 `create-next-app` 기본 템플릿에 Firebase·Gemini 문단만 덧댄 상태다. **구조 파악은 README가 아니라 이 문서를 본다.**

## 1. 스택

Next.js **16 App Router** (`src/app/`) · React 18 · TypeScript · Tailwind
Firebase (Auth + Firestore) · Google Generative AI(Gemini) · react-i18next(리소스 번들, 플러그인 없음)
Vercel 배포 (GitHub Actions `deploy.yml` — main push 시 type-check → lint → build → deploy)

**Firebase는 Auth와 Firestore만 쓴다.** 브라우저의 Firestore 클라이언트 SDK는 이제 쓰지 않는다 — 읽기는 전부 서버 API(`/api/portfolio`)나 서버 컴포넌트(Admin SDK)를 거친다(googleapis가 차단된 망 대응). `firebase.json`에 `firestore.rules`만 있고 Hosting 설정은 없다 — 호스팅은 Vercel이다.

**콘텐츠 편집 경로는 Firebase 콘솔 또는 서비스 계정 스크립트뿐이다.** 관리자 편집 UI(/admin)는 2026-09에 제거했고, `firestore.rules`는 `profiles`·`portfolio`의 클라이언트 쓰기를 전면 차단한다. 관리자 이메일로 로그인해도 브라우저에서 쓸 수 없는 게 정상이다.

⚠️ **Firestore 규칙은 Vercel 파이프라인이 배포하지 않고, firebase CLI도 쓰지 못한다**(이 머신의 CLI 계정에 프로젝트 권한이 없어 엉뚱한 프로젝트로 갈 수 있다). `.env.local`의 서비스 계정으로 Rules REST API(룰셋 생성 → `releases/cloud.firestore` 전환)를 호출한다. 대상 프로젝트는 **`intro-site-e88aa`**(`.firebaserc`, 지우지 말 것).

## 2. 다국어 — 루트가 한국어다

```
/          한국어 (대표본, 별도 /ko 없음)
/en /ja /zh /es /fr /de /pt /ru
```

`src/proxy.ts`(옛 middleware.ts)가 브라우저 `Accept-Language`를 보고 해당 로케일로 보낸다. **한국어 선호 사용자는 루트에 머문다.** `/ko`와 `/ko/*`는 접두사를 뗀 경로로 308 통합된다(`next.config.ts`).

**루트 레이아웃이 둘이다**(2026-10). 한국어 쪽은 라우트 그룹 `app/(ko)/`(홈·소개·여정·포트폴리오), 8개 로케일은 `app/[lang]/`(홈·소개, `generateStaticParams`). `app/layout.tsx`는 없다 — 각 레이아웃이 공통 껍데기 `app/RootShell.tsx`에 언어만 넘긴다. 예전엔 레이아웃 하나가 `<html lang>`을 정하려고 `headers()`로 경로를 읽었고, 그 한 줄 때문에 **모든 페이지가 요청마다 서버 렌더**됐다. 지금은 전부 사전 렌더 + 10분 재검증(`export const revalidate = 600`)이다. **레이아웃·페이지에서 `headers()`·`cookies()`를 읽으면 그 경로가 다시 동적 렌더로 돌아간다** — `npm run build` 출력에서 `ƒ`가 아니라 `○`/`●`인지 확인할 것. 두 루트 레이아웃 사이의 이동(`/` ↔ `/en`)은 전체 페이지 로드다(Next의 동작).

언어별로 다른 건 메타데이터·짧은 라벨뿐이라 `app/homePage.tsx`·`app/about/aboutPage.tsx`의 표 하나에 산다(`(ko)`와 `[lang]`의 page.tsx가 같이 쓴다). 루트 메타데이터는 `app/rootMetadata.ts`. **자기 `openGraph`를 정의하는 페이지는 `images: OG_IMAGES`(`components/seo/ogMeta.ts`)를 같이 넣어야 한다** — 얕은 병합이라 빼먹으면 그 페이지의 og:image가 사라진다.

⚠️ **`loading.tsx`를 만들지 말 것.** `[lang]`이 1단계 경로를 전부 받으므로 `/xx` 같은 미지의 경로는 `[lang]/layout.tsx`의 `dynamicParams = false`로 404가 되고, 화면은 `app/global-not-found.tsx`가 그린다(`next.config.ts`의 `experimental.globalNotFound` — 루트 레이아웃이 둘이라 `app/not-found.tsx` 하나로는 받을 수 없다). loading.tsx(Suspense 경계)가 있으면 200 셸이 먼저 흘러가 프로덕션에서 소프트 404(200)가 된다. 2026-09에 실제로 겪은 문제다. `(ko)/not-found.tsx`는 한국어 쪽 페이지가 `notFound()`를 던졌을 때 쓰인다.

**홈은 회전 프로필 카드다**(2026-09-28, 본인 요청으로 9/10 개편 전 디자인 복원). 앞면은 profiles/main_{lang}(`app/homeData.ts`가 admin SDK로 읽고 10분 캐시), 뒷면은 챗코가 개발자 프로필 — Firestore dev_* 문서는 9/10에 삭제돼 `features/profile/devProfiles.ts` 코드 상수로 둔다(2027-01-01 본인 결정으로 명함과 같은 내용·헤드셋 고양이 캐릭터로 바꿈, 문구 원본은 chatgptkrguide.com/card). 카드 가장자리 좌우 스와이프, 또는 카드에 포커스한 뒤 좌우 화살표 키로 뒤집힌다(`useCardFlip`). 안 보이는 면은 `inert`다. 데이터는 서버에서 props로 넘기므로 /api/profile은 없다. 9/10 개편판 홈(대표 프로젝트 5:3·요즘·연락)은 `68d9d01`에 있다. **홈만 예전 색(파랑 강조·호박색 소개 선)이다** — `<main className="theme-classic">`가 있으면 `globals.css`의 `html:has(.theme-classic)`이 토큰을 바꾼다(메뉴·챗 패널 포함). 다른 페이지는 기본 팔레트.

⚠️ **검색엔진·AI 크롤러는 리디렉트하지 않고 루트에 그대로 둔다** — `proxy.ts` 상단 `BOTS` 정규식이 그 장치다(googlebot·yeti·claudebot·gptbot·perplexitybot 등). 색인 안정성을 위한 의도된 동작이니 "봇 예외 처리가 왜 있지" 하고 지우지 말 것. 새 크롤러 UA를 추가할 일은 있어도 제거할 일은 없다.

**지원 언어의 단일 출처는 `src/lib/site.ts`다**(`LANGS`·경로/hreflang·OG locale·BCP-47). 라우트·sitemap·IndexNow·미들웨어·API 언어 검증·JSON-LD가 전부 여기서 파생된다. 로케일을 추가하면 `site.ts`의 `LANGS`에 넣고, 문자열 표들 — `src/locales/{lang}.json` · `app/homePage.tsx` · `app/about/aboutPage.tsx` · `features/profile/defaultProfiles.ts` · `app/about/factLabels.ts` · `components/seo/schemas/{profilePage,website}.ts` · `components/seo/SEOProfile.tsx` — 를 채우면 타입 오류가 빠진 곳을 알려준다.

**`/about`은 9개 언어 전부 있다.** 본문은 `app/about/AboutContent.tsx` 하나를 공유한다. 데이터는 서버에서 Firestore를 직접 읽는다(`aboutData.ts`, 10분 캐시) — 클라이언트에서 읽으면 googleapis가 차단된 망에서 비어버린다. **포트폴리오 데이터는 ko·en·ja·zh에만 있어** 나머지 5개 언어는 기술 스택·학력만 영어 데이터로 채우고 산문형 섹션(목표·가치관)은 아예 표시하지 않는다 — 없는 내용을 번역해 지어내지 않기 위함이다.

**i18n.** UI 문자열은 `src/locales/*.json`을 번들에 넣어 i18next `resources`로 준다(런타임 fetch·언어 감지 플러그인 없음). **서버는 요청마다 `createI18n(lang)` 인스턴스를 만든다**(`I18nProvider`가 layout에서 lang을 받음) — 모듈 싱글턴의 언어를 요청마다 바꾸면 동시 요청이 섞이고, 서버가 ko로만 렌더하면 /zh 등에서 하이드레이션이 깨진다(2026-09 실제 발생). 클라이언트는 `<html lang>`과 같은 언어로 시작하는 싱글턴. 언어 변경은 `lib/locale.ts`의 `setLocale(i18n, lang)`으로만(i18next·localStorage·`NEXT_LOCALE` 쿠키·`<html lang>`을 한 번에). 서버 컴포넌트는 같은 사전을 `app/about/labels.ts`로 읽는다.

## 3. Next 16 — `proxy.ts`

2026-12-08에 `src/middleware.ts`를 `src/proxy.ts`(함수 `proxy`)로 옮겼다(Next 16에서 middleware는 deprecated). proxy는 **Node.js 런타임이 기본**이고 `runtime` 설정을 넣으면 오류가 난다. 하는 일(서브도메인 rewrite·언어 리디렉트·봇 예외)과 matcher는 그대로다.

그 외 Next 16 항목도 적용된다: `params`/`searchParams`는 Promise(`await`), `useSearchParams()` 쓰는 컴포넌트는 `<Suspense>` 필수, 캐시는 명시적 opt-in.

React는 아직 **18.3.1**이다(Next 16 + React 18 조합). 19 전용 API를 쓰지 않는다.

## 4. 챗봇 — 두 개의 경로와 살아있는 컨텍스트

`/api/gemini`로 POST(경로 이름은 그대로). **답하는 모델은 `ANTHROPIC_API_KEY`가 있으면 Claude(`claude-opus-5-5`, effort low), 없고 `GEMINI_API_KEY`가 있으면 Gemini, 둘 다 없으면 외부 Cloud Run 서비스로 포워딩한다**(2026-11-11 Claude 로 바꿈, 고르는 곳은 `api/gemini/model.ts`의 `chatProvider`·`startChatStream` — 평가 스크립트도 같은 함수를 쓴다. 검색용 임베딩은 Claude 에 임베딩 모델이 없어 Gemini 그대로)(`GEMINI_API_FALLBACK_URL`, 허용 호스트는 `api/gemini/security.ts`). 챗봇이 "왜 다른 답을 하지" 싶으면 **어느 경로를 타는지부터** 확인한다.

컨텍스트 구성:
- `src/data/knowledge.ts` — 정적 지식 베이스
- `lib/rag.ts` · `chunks.ts` · `embeddings.ts` — 청킹·임베딩·검색 (지식이 작은 지금은 전문을 통째로 넣어 검색을 건너뛴다 — 아래 '공개 범위')
- `lib/blogContext.ts` — **네이버 블로그 RSS를 근황 컨텍스트로 주입** (캐시 TTL 24시간). 일기 포함, 글마다 RSS의 본문 앞부분(약 360자)까지

- `lib/timetableContext.ts` — **이번 학기 주간 시간표·온라인 수업·학기 중 공휴일** (Firestore `task_timetables/yeojunsu`, TemuTemu와 공유, 1시간 캐시). 날짜별 수업(휴강 반영)은 개인 플랫폼 `sync-timetable` 크론이 같은 시간표로 Google '수업' 캘린더를 채워 liveContext 일정으로 들어온다. 학기 기간·과목 메모·공휴일은 파일 상단 상수 — 학기가 바뀌면 여기와 플랫폼 `lib/timetable-sync.ts`를 같이 고친다.

블로그 RSS TTL을 줄이면 외부 호출이 늘어난다. 1시간 → 24시간으로 올린 이력이 있으니 되돌리지 말 것.

`lib/rateLimit.ts` 적용 대상이다 — 챗 API는 비용이 나가는 경로다. rate limit 문서에는 `expireAt`(Timestamp)이 들어간다 — **`rate_limits` 컬렉션에 `expireAt` 필드로 Firestore TTL 정책을 켜 둬야** 만료 문서가 지워진다(코드는 필드만 쓴다. 정책은 콘솔에서 한 번 설정).

**대화 로그·웹훅·카톡 알림은 `after()`로 예약한다**(`api/gemini/sideEffects.ts`). await 없이 던져 두면 서버리스 함수가 응답 종료와 함께 멈춰 간헐적으로 사라진다. 챗 경로의 외부 호출(실시간 컨텍스트·블로그 RSS·fallback·알림)에는 전부 타임아웃이 있다 — 새 외부 호출을 넣으면 `AbortSignal.timeout`을 같이 넣는다.

**고칠 때는 평가부터.** `npm run persona:eval -- <라벨> [--base 이전결과.json]`이 고정 질문 58개(실제 로그의 상위 질문, `scripts/persona-eval.questions.ts`)를 운영과 같은 프롬프트·모델 설정으로 돌려 `eval-results/`(gitignore)에 답변과 지표를 남긴다. 프롬프트·`knowledge.ts`·컨텍스트 포맷을 고치기 전후로 돌려 나란히 본다 — 방문이 적어 운영에서는 비교가 안 되고, 감으로 고치면 옆이 튀어나온다("음," 남발을 잡았더니 다른 버릇이 생김). 확률적인 실패는 `--only <id> --repeat 6`으로 찾는다. Gemini를 질문 수만큼 부르지만 로그·알림·rate limit은 건드리지 않는다.

**말투의 재료는 `src/data/voiceSamples.ts`다.** 본인이 직접 쓴 답만 넣는다(AI가 대신 쓰거나 다듬은 문장 금지 — 모델의 말투를 다시 먹이는 꼴이 된다). 규칙은 "하지 말 것"을 줄일 뿐 말투를 만들지 못하고, `knowledge.ts`는 일부러 명사형 사실만 담아서, 표본이 없으면 답이 정확해도 FAQ처럼 읽힌다.

**날짜·기록 유무 같은 판정은 모델에게 시키지 않고 코드가 적어 준다**(`lib/liveContext/formatters.ts`). 수면 기록이 어젯밤 것인지, 식사 기록이 없는 게 안 먹었다는 뜻인지, 달력 항목이 쉬는 날인지, 일정이 오늘 것인지 내일 것인지, 오늘 요일에 수업이 있는지(`timetableContext.ts`), 적힌 연도가 올해인지 작년인지(`systemPrompt.ts`의 `annotateYears`)를 모델이 추론하게 두면 틀린다 — 2026-10 평가에서 한 달 전 수면 기록을 어젯밤 일로, 국군의 날을 휴강 사유로 답했다. 공휴일 달력의 기념일은 아예 넘기지 않는다.

**답변은 내보내기 전에 `api/gemini/replyFilter.ts`를 거친다.** 맨 앞의 추임새("음, ")를 떼고 프롬프트 유출을 끊는다 — 둘 다 규칙만으로는 열 번에 한 번쯤 새서 코드로 보장한다. 라우트·fallback·평가 스크립트가 같이 쓴다.

**기분은 예외다.** 기분은 기록하지 않아서 "기분 어때?"에는 "좋아"라고 가볍게 답하게 해 뒀다(2026-10-01 본인 결정: "그냥 좋다고 해"). "지어내지 않는다"에 어긋난다고 되돌리지 말 것.

**모델 설정은 `api/gemini/model.ts` 한 곳.** 추론 토큰 상한(`DEFAULT_THINKING_BUDGET`)은 512 — 0이면 3배 빠르지만 금지한 추임새와 지어낸 일화가 늘었다(같은 파일 주석에 실험 수치). 시스템 프롬프트 유출은 규칙만으로 못 막는다(같은 요청에 한 번은 거절, 한 번은 전문 출력) — `security.ts`의 `findPromptLeak`이 출력에서 프롬프트 소제목을 보면 끊는다. **`systemPrompt.ts`의 소제목("말투 규칙:" 등)을 바꾸면 그 정규식도 맞출 것.**

**페르소나.** 챗봇은 "준수 정보로 만든 AI 분신"이다 — 1인칭으로 말하되 "AI냐"고 물으면 속이지 않는다. 말투는 긍정적·담백, 1~3문장, 추임새("음")로 시작하지 않음, 문단 나누기·되풀이 맞장구 금지. 2026-09-17 실대화 테스트에서 "음," 남발·취향 모순(매운 거 못 먹는데 짬뽕)·AI 부정을 고친 결과다.

**공개 범위 — "너무 위험한 것만 빼고 다 준다"**(2026-10-01 본인 결정: 정보를 안 주면 재미가 없다). 챗봇에 넘기는 정보를 "안전하게" 줄이는 쪽으로 고치지 말 것 — 가리거나 빼기 전에 물어본다. 넘기지 않는 것은 **GPS 좌표·저장된 장소의 좌표**(집 위치를 정확히 특정)와 인증정보류뿐이다. 챗봇이 물어도 거절하는 것은 전화번호·주민번호·계좌·비밀번호·집 상세 주소, 그리고 본인이 공개하지 않기로 한 **학점·수입(월 소득·매출·외주로 받은 돈)·외주 고객을 알게 된 경위**다(2026-10-01). 정보에 없는 내 얘기는 숨기는 척("말하기 좀 그렇다")하지 않고 "아직 여기 안 적어놨어"로 답한다 — 이 답은 못 답한 질문으로 집계돼 카톡 알림에 뜨니, 그걸 보고 `knowledge.ts`를 채운다. 그래서 `knowledge.ts`는 전문을 통째로 넣고(12,000자를 넘으면 그때 RAG 검색으로 돌아간다 — 임베딩 사전계산은 계속 유지), 포트폴리오 섹션도 전부 항상 넣고(프로젝트를 묻는 질문엔 케이스 스터디까지), 블로그는 일기도 RSS에 실린 본문 앞부분까지 넘긴다.

**개인정보 경계.** 실시간 컨텍스트(`lib/liveContext`)는 위치(현재·최근 이동 기록·날짜별 머문 곳)와 수면(기록일·취침/기상·단계), 할 일 목록, 영어 공부 기록을 **그대로 넘기고**, GPS 좌표는 넘기지 않는다. 챗봇은 위치·수면 시각·집/학교 위치 질문에 답한다 — 2026-09-10에 막았다가 2026-09-16 본인 결정으로 다시 열었다. 생일은 월·일까지 모델에 준다(`lib/dateContext.ts`, 2026-09-17 공개). 장소 이름에 지인 이름이 들어 있어도("OOO 집") 가리지 않고 그대로 넘긴다 — 2026-10-01에 가렸다가 본인 요청으로 되돌렸다. “개인정보가 새는 버그”로 보고 다시 막지 말 것. 서버 캐시(live·blog·timetable·portfolioContext·portfolioData·about·home)는 `lib/cached.ts` 헬퍼를 쓴다.

## 4-1. 방문 기록 (2026-12-29)

방문자가 무엇을 보고 어디서 나가는지, 채팅을 얼마나 여는지 직접 기록한다(바깥 분석 도구 없음).

- 흐름: 브라우저 `lib/track.ts`(쌓기·보내기) + `features/analytics/SiteTracker.tsx`(본 화면·머문 시간·스크롤·누른 것, `RootShell`에 한 번) → `POST /api/track` → Firestore `site_events`(기록 하나가 문서 하나). 채팅 쪽 기록은 `TopBar`·`PromptBox`·`useChat`·`ChatInviteBanner`·`InquiryForm`에서 `track()`을 부른다. 기록 종류는 `lib/siteEvents.ts`의 `EVENT_TYPES` — **새 종류를 쓰려면 여기에 먼저 넣는다**(없는 종류는 서버가 버린다).
- **보기: `npm run stats`**(`-- --days 30`, `-- --all`은 내 기기 포함). 터미널에 요약, 자세한 판(방문 하나하나의 흐름·대화)은 `site-stats/report.html`(gitignore — 방문자가 친 질문이 들어 있다). 계산은 `lib/siteStats.ts`.
- **넣지 않는 것: IP·입력한 글·연락처.** 질문 글은 `chat_logs`에만 있고, 채팅 요청에 같이 가는 무작위 세션 번호(`sid`)로 방문 기록과 잇는다. IP는 횟수 제한에만 쓴다. 누른 버튼의 이름(40자)과 링크 주소는 남는다 — 방문자가 쓴 글이 버튼 이름으로 나오는 화면을 만들면 `data-track`으로 이름을 고정할 것.
- 기록하지 않는 브라우저: 추적 거부 신호(GPC·DNT)를 켠 곳, 자동화 브라우저(`navigator.webdriver` — 그래서 e2e가 운영 기록에 안 섞인다), 봇 UA(서버 `isBot`).
- **내 기기 빼기: 그 브라우저에서 `/?own=1`을 한 번 연다**(`/?own=0`으로 지움). 기록은 남되 `own: true`가 붙어 통계 기본값에서 빠진다. 카톡·인스타 인앱 브라우저는 저장소가 따로라 각각 한 번씩.
- 머문 시간은 떠나는 순간뿐 아니라 머무는 중간(2·5·10·20·30초…)에도 남긴다. 떠날 때 보내는 전송(beacon)을 브라우저가 버릴 수 있어서다 — 자동화 브라우저에서 다른 주소로 넘어갈 때 실제로 빠졌다. 통계는 같은 화면의 가장 큰 값을 쓴다. 중간 기록을 "중복"이라고 지우지 말 것. 중간값은 2초를 기다리지 않고 바로 보내고, 스크롤이 멈추면(1.2초) 내려간 깊이도 따로 남긴다. **2초 안에 나간 방문은 떠날 때 전송 하나에만 기대므로 빠질 수 있다**(2026-12-29 시험: 크롬은 같은 사이트 이동·새로고침·탭 닫기 때 도착, 바깥 사이트로 넘어갈 때와 사파리 계열 엔진은 도착하지 않음).
- 모델 호출이 실패해 대체 문장이 나간 대화는 `chat_logs`에 `failed: true`로 남는다(화면에는 답이 온 것으로 보여 방문 기록만으로는 모른다). 통계의 'AI 실패(대체 문장)'가 이 숫자다.
- **다른 사이트도 같은 통로로 기록한다**(2026-12-29). 그 사이트의 모든 페이지에 `<script defer src="https://yeojoonsoo02.com/t.js"></script>` 한 줄을 넣으면 본 화면·머문 시간·스크롤·누른 것·화면 오류가 기록되고, 주소만 바뀌는 화면 이동(pushState)도 센다. 사이트가 따로 남기고 싶은 일은 `window.visit?.('이름', { 값 })`(기록 종류 `custom`).
  - 어느 사이트 것인지는 서버가 요청의 Origin 으로 정해 `site` 필드에 적는다(`lib/siteEvents.ts`의 `siteOf`). **`*.yeojoonsoo02.com` 서브도메인은 그냥 받고, 다른 도메인은 `EXTRA_SITES`에 넣어야 받는다**(없으면 403). `site`가 없는 옛 기록은 소개 사이트 것이다.
  - 보기: `npm run stats -- --site gage.yeojoonsoo02.com`(보고서는 `site-stats/report-<사이트>.html`). 기본 출력 맨 위에 기록이 들어온 사이트 목록이 나온다.
  - `public/t.js`는 `src/embed/tracker.ts`를 묶어 **커밋해 두는 파일**이다. `lib/track.ts`·`lib/pageWatch.ts`·`lib/siteEvents.ts`·`embed/tracker.ts`를 고치면 `npm run embed:build`로 다시 묶어 같이 커밋한다(안 하면 `tests/unit/embed-build.spec.ts`가 실패한다). 화면을 재는 코드는 `lib/pageWatch.ts` 하나이고 이 사이트의 `SiteTracker`와 `t.js`가 같이 쓴다.
  - 다른 주소로 보낼 때는 `text/plain`으로 보낸다(사전 확인 OPTIONS 없이 가게). 내 기기 표시(`?own=1`)·방문자 번호는 사이트마다 따로다(브라우저 저장소가 주소별이라). 그 사이트가 스크립트·연결 출처를 제한(CSP)하면 `script-src`·`connect-src`에 `https://yeojoonsoo02.com`을 넣어야 한다.
- 비용 막기: IP당 시간당 묶음 300개 + 사이트마다 하루 3,000개(`api/track/route.ts`). 문서에 `expireAt`(1년 뒤)이 들어간다 — `site_events` 컬렉션에 TTL 정책을 켜야 지워진다(콘솔에서 한 번).
- 시험: `tests/unit/site-events.spec.ts`·`site-stats.spec.ts`, `tests/e2e/tracking.spec.ts`(가짜 `/api/track`), `tests/api/track.spec.ts`(거절만 — 저장되는 요청은 보내지 않는다). `tests/e2e/embed.spec.ts`(다른 주소의 페이지가 `/t.js`를 불러 쓰는 상황). e2e는 `sendBeacon`을 막아 둔다 — 화면이 닫힐 때의 beacon은 가짜 응답(`page.route`)을 거치지 않고 실제 서버로 가서 시험 기록이 운영 통계에 섞였었다.

## 5. 시크릿

`.env.local`(로컬) / Vercel 환경변수(프로덕션). `.env.example`에 키 이름만 둔다.
`firebaseAdmin.ts`가 쓰는 서비스 계정 키, `GEMINI_API_KEY`, 실시간 컨텍스트·카카오 알림 토큰이 여기 해당한다.

> Vercel env 설정 시 `echo` 파이프 금지(개행 포함) → `printf` 사용, 설정 후 `vercel env pull`로 빈 값·`\n` 둘 다 검증 (전역 규칙).

## 6. 명령어

```bash
npm run dev
npm run build
npm run type-check      # tsc --noEmit — CI가 이걸 먼저 돌린다
npm run lint            # eslint src tests
npm run test:e2e        # playwright (최초 1회 test:e2e:install)
npm run indexnow        # 색인 즉시 제출
npm run embeddings:build # 지식 청크 임베딩 사전계산 (GEMINI_API_KEY 필요)
npm run persona:eval -- <라벨>  # 챗봇 말투 평가 (Gemini 58회 호출, 결과는 eval-results/)
```

⚠️ **`src/data/knowledge.ts`를 고쳤으면 `npm run embeddings:build`를 함께 돌린다.** 청크 임베딩은 빌드 타임에 계산해 `src/data/chunkEmbeddings.generated.ts`에 넣어둔다(콜드스타트마다 임베딩 API를 부르지 않기 위함). 재생성을 잊으면 해시가 어긋난 청크만 런타임에 실시간 임베딩으로 폴백하고 서버 로그에 경고가 남는다 — 동작은 하지만 아끼려던 비용이 다시 나간다.

**push 전 최소 `type-check` + `lint`** — 실패하면 GitHub Actions가 배포 전에 막는다. CI는 Playwright를 돌리지 않으니 라우팅·404를 건드렸으면 `npm run test:e2e`를 로컬에서 직접 돈다.

**포트폴리오는 케이스 스터디 구조다**(2026-09 개편, 근거: 채용 담당자·시니어 조사). `Project`에 summary/status/period/role/context/problem/decisions/highlights/outcome/lessons가 있고 데이터 없는 섹션은 렌더하지 않는다. 대표 4개(featured, order 1~4)는 /portfolio에서 크게, 나머지는 아카이브 행. **수치·기간·이유를 모르면 비워 둔다 — 지어내지 않는다.** 로그인 게이트는 없앴다(리뷰어의 20초 예산). personalInfo·hobbies는 챗봇용으로만 남아 화면에 없다. **목록·상세 모두 한국어판을 서버에서 읽어 첫 HTML에 싣는다**(`features/portfolio/portfolioData.ts` — `/api/portfolio`와 같은 캐시). 상세는 자기 제목·canonical을 갖고 없는 id는 404다. 다른 언어는 브라우저가 `/api/portfolio?lang=`으로 받는데, **데이터는 ko·en·ja·zh에만 있어 나머지 5개 언어는 영어판을 돌려준다.**

**디자인 시스템**(`globals.css`): 토큰 --paper/--surface/--ink/--muted/--rule/--accent(#b5402c, 유일한 강조색)/--font-serif(Noto Serif KR, 제목만)/--font-sans(Pretendard). 카탈로그 선택은 명조+고딕 혼용·5:3 비대칭·border-left 수작업 디테일 세 가지. 기존 이름(--primary·--foreground 등)은 alias. 그림자는 2층, 다크는 border. Tailwind 기본 파랑·그라디언트·스킬 바·균일 3칸 카드는 넣지 않는다.

**콘텐츠 정본.** 챗봇 정본은 `src/data/knowledge.ts`, 화면 데이터는 Firestore(`portfolio/*_{lang}`, `profiles/main_{lang}`). 영문 표기는 "Yeo Junsu"(여권 철자, 2026-11-19 유튜브 채널과 통일. 이전 표기 Junsu Yeo·Yeojunsu는 alternateName·키워드로만), 직업은 "대학생 개발자", 기술 스택은 세 곳(knowledge·Firestore skills·JSON-LD)이 같은 합집합을 갖는다. 하나를 고치면 셋을 같이 고친다.

### 의존성·서버 코드를 바꿨으면 미리보기에서 먼저 확인 (2026-12-08)

`npm run check:preview` — 지금 브랜치를 Vercel 미리보기(운영 아님)로 올리고, 그 배포된 런타임에서 `tests/` 전체를 돌린다.
이미 있는 미리보기 주소가 있으면 `scripts/preview-check.sh <주소>`.

- 왜: firebase-admin 14로 올렸을 때 로컬 build·e2e는 다 통과했는데 Vercel 런타임에서만 `ERR_REQUIRE_ESM`으로 죽어 운영 API가 4분간 500이었다. 사전 렌더된 화면은 멀쩡해서 화면 시험으로는 안 잡힌다.
- `tests/api/runtime.spec.ts`가 `/api/portfolio`·`/api/visits`·`/api/inquiry`를 실제로 부른다. 모델 호출·방문 수 증가·문의 저장은 일어나지 않는다.
- `firebase-admin`·`firebase`·`next`·`jose` 계열을 올리거나 `src/lib/firebaseAdmin.ts`, `src/app/api/**`를 고쳤으면 main에 push하기 전에 반드시 돌린다.
- `package.json`의 `overrides`(`jwks-rsa` 3.x, `@grpc/grpc-js`)는 이 문제 때문에 있다. 지우기 전에 미리보기에서 확인한다.
- firebase-admin 14는 Node 22 이상. 이 맥 기본 Node(20)로 `npm i` 하면 `@google-cloud/firestore`가 조용히 빠진다 → `PATH=/opt/homebrew/bin:$PATH`.

## 7. TnB (옛 TemuTemu 팀 공간, task.yeojoonsoo02.com)

2026-09-21에 별도 프로젝트로 분리했다 — 지금은 `Work/ETC/task.yeojoonsoo02`(GitHub `chatgptkrguide/TnB-task`, Vercel 프로젝트 `tnb`, 2026-10-01 이름 변경 · 2026-10-07 로컬 폴더 이름을 `TnB`에서 바꿈). 이 저장소에는 옛 링크(`/task`, `/task.html`, `/task-timetable.html`)를 새 도메인으로 넘기는 리디렉트만 남아 있다(`next.config.ts`).

단, **Firestore는 계속 공유한다** — `task_members`·`task_presence`·`task_timetables`·`task_files` 컬렉션은 이 Firebase 프로젝트에 있고 TnB가 서비스 계정으로 읽고 쓴다(이름만 바뀌었고 컬렉션 · Blob 스토어 `temutemu-files`는 그대로). 이 컬렉션들을 정리하거나 서비스 계정 키를 교체할 때는 그쪽도 같이 챙긴다.

## 8. 커밋

Conventional Commits + 스코프: `feat(chat):`, `fix(seo):`, `chore(chat):`
main push = 프로덕션 배포다. 확인 없이 main에 올리지 않는다.

<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
