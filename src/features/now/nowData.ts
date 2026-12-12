import 'server-only';
import { adminDb } from '@/lib/firebaseAdmin';
import { cached } from '@/lib/cached';

// /about 「지금 하는 일」 데이터. scripts/now-update.mjs 가 하루 한 번 site_now/current 에 쓴다
// (출처: 공개 GitHub 커밋 + 비공개 저장소는 미리 정한 문장·숫자만 + 상황판에서 미리 정해 둔 공개 문장만). 여기서는 읽기만 한다.

export interface NowShipped {
  repo: string;
  url: string;
  commits: number;
  notes: string[];
}

// 비공개 저장소 요약 — 저장소 이름·주소·커밋 제목 없이 미리 정한 공개 문장과 숫자만 온다.
export interface NowPrivate {
  items: { text: string; commits: number }[];
  otherRepos: number;
  otherCommits: number;
}

export interface NowLang {
  doing: string[];
  shipped: NowShipped[];
  private: NowPrivate | null;
}

export interface NowData {
  updatedAt: string;
  ko: NowLang;
  en: NowLang;
}

const TTL = 10 * 60 * 1000;
const ERROR_TTL = 60 * 1000;
// 갱신이 2주 넘게 멈췄으면 "지금"이 아니므로 칸을 숨긴다.
const STALE_MS = 14 * 86400_000;

const count = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);

function parsePrivate(raw: unknown): NowPrivate | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const items = (Array.isArray(r.items) ? r.items : [])
    .map((it) => (it ?? {}) as Record<string, unknown>)
    .filter((it) => typeof it.text === 'string' && it.text.trim() !== '')
    .map((it) => ({ text: String(it.text), commits: count(it.commits) }));
  const result = { items, otherRepos: count(r.otherRepos), otherCommits: count(r.otherCommits) };
  return items.length === 0 && result.otherRepos === 0 ? null : result;
}

const strings = (v: unknown): string[] =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && x.trim() !== '') : [];

function parseLang(raw: unknown): NowLang {
  const r = (raw ?? {}) as Record<string, unknown>;
  const shipped = Array.isArray(r.shipped) ? r.shipped : [];
  return {
    doing: strings(r.doing),
    shipped: shipped
      .map((s) => s as Record<string, unknown>)
      .filter((s) => typeof s.repo === 'string' && typeof s.url === 'string' && String(s.url).startsWith('https://github.com/'))
      .map((s) => ({
        repo: String(s.repo),
        url: String(s.url),
        commits: typeof s.commits === 'number' ? s.commits : 0,
        notes: strings(s.notes),
      })),
    private: parsePrivate(r.private),
  };
}

const loadNow = cached<NowData | null>(
  async () => {
    if (!adminDb) return null;
    const snap = await adminDb.collection('site_now').doc('current').get();
    const data = snap.data();
    if (!data || typeof data.updatedAt !== 'string') return null;
    if (Date.now() - new Date(data.updatedAt).getTime() > STALE_MS) return null;
    return { updatedAt: data.updatedAt, ko: parseLang(data.ko), en: parseLang(data.en) };
  },
  null,
  { ttl: TTL, errorTtl: ERROR_TTL, name: 'now' },
);

/** 한국어는 ko, 나머지 언어는 영어판(다른 언어 문장은 지어내지 않는다). */
export async function getNow(lang: string): Promise<{ updatedAt: string; data: NowLang } | null> {
  const now = await loadNow();
  if (!now) return null;
  const data = lang === 'ko' ? now.ko : now.en;
  if (data.doing.length === 0 && data.shipped.length === 0 && !data.private) return null;
  return { updatedAt: now.updatedAt, data };
}
