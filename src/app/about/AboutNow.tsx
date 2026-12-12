import { getNow } from '@/features/now/nowData';
import { getLabels } from './labels';
import { AboutSectionTitle } from './SectionTitle';
import { safeHref } from '@/lib/safeHref'

// 「지금 하는 일(Now)」 — 손으로 고치지 않아도 이번 주 근황이 보이게.
// scripts/now-update.mjs 가 매일 아침 site_now/current 를 다시 쓴다. 데이터가 없거나 2주 넘게
// 멈췄으면 칸을 통째로 숨긴다(오래된 "지금"은 없는 것보다 나쁘다).

const mutedStyle = { color: 'var(--muted)' } as const;

function formatDay(iso: string, lang: string): string {
  try {
    return new Intl.DateTimeFormat(lang === 'ko' ? 'ko-KR' : lang, { month: 'short', day: 'numeric' }).format(
      new Date(iso),
    );
  } catch {
    return iso.slice(0, 10);
  }
}

export default async function AboutNow({ lang }: { lang: string }): Promise<JSX.Element | null> {
  const now = await getNow(lang);
  if (!now) return null;
  const t = getLabels(lang);
  const { doing, shipped, private: priv } = now.data;
  // 문장은 한국어판·영어판 두 벌뿐이다 — 다른 언어 페이지에서도 영어 문장임을 밝혀 둔다.
  const textLang = lang === 'ko' ? 'ko' : 'en';

  return (
    <div>
      <AboutSectionTitle>{t('nowTitle')}</AboutSectionTitle>
      <p className="meta -mt-2 mb-5" style={mutedStyle}>
        <time dateTime={now.updatedAt}>{t('nowUpdated').replace('{{date}}', formatDay(now.updatedAt, lang))}</time>
      </p>

      {doing.length > 0 && (
        <ul className="space-y-2.5 text-base leading-[1.7] max-w-[62ch]" lang={textLang}>
          {doing.map((line) => (
            <li key={line} className="pl-3.5" style={{ borderLeft: '2px solid var(--accent)', wordBreak: 'keep-all' }}>
              {line}
            </li>
          ))}
        </ul>
      )}

      {shipped.length > 0 && (
        <div className="mt-7">
          <h3 className="meta mb-3">{t('nowShipped')}</h3>
          <ul className="space-y-4 text-base leading-[1.7] max-w-[62ch]">
            {shipped.map((s) => (
              <li key={s.repo} className="pl-3.5" style={{ borderLeft: '2px solid var(--rule)' }}>
                <p className="flex flex-wrap items-baseline gap-x-2">
                  <a href={safeHref(s.url)} target="_blank" rel="noopener" className="link-u font-medium">
                    {s.repo}
                  </a>
                  <span className="meta">{t('nowCommits').replace('{{n}}', String(s.commits))}</span>
                </p>
                {s.notes.length > 0 && (
                  <ul className="mt-1 text-[0.9375rem] leading-[1.6] space-y-0.5" style={mutedStyle} lang={textLang}>
                    {s.notes.map((note) => (
                      <li key={note} style={{ overflowWrap: 'anywhere' }}>
                        {note}
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      {priv && (
        <div className="mt-7">
          <h3 className="meta mb-3">{t('nowPrivate')}</h3>
          <ul className="space-y-2 text-base leading-[1.7] max-w-[62ch]">
            {priv.items.map((it) => (
              <li key={it.text} className="pl-3.5 flex flex-wrap items-baseline gap-x-2" style={{ borderLeft: '2px solid var(--rule)' }}>
                <span lang={textLang} style={{ wordBreak: 'keep-all' }}>{it.text}</span>
                <span className="meta">{t('nowCommits').replace('{{n}}', String(it.commits))}</span>
              </li>
            ))}
            {priv.otherRepos > 0 && (
              <li className="pl-3.5 text-[0.9375rem]" style={{ borderLeft: '2px solid var(--rule)', ...mutedStyle }}>
                {t('nowPrivateOthers')
                  .replace('{{repos}}', String(priv.otherRepos))
                  .replace('{{n}}', String(priv.otherCommits))}
              </li>
            )}
          </ul>
        </div>
      )}
    </div>
  );
}
