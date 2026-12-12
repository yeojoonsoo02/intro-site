import { isPastInterest, type Interest } from '@/features/profile/profile.model';
import { getLabels } from './labels';
import { AboutSectionTitle } from './SectionTitle';

interface AboutInterestsProps {
  interests: Interest[];
  lang: string;
}

const labelOf = (it: Interest) => (typeof it === 'string' ? it : it.label);

function Chips({ items, past }: { items: Interest[]; past: boolean }): JSX.Element {
  return (
    <div className="flex flex-wrap gap-2">
      {items.map((it) => (
        <span
          key={labelOf(it)}
          className="px-3 py-1 text-[0.9375rem]"
          style={
            past
              ? // 예전 취미: 바탕 없이 테두리만 — 지금 취미보다 한 단계 낮게
                { color: 'var(--muted)', border: '1px solid var(--rule)', borderRadius: 'var(--r-md)' }
              : { background: 'var(--surface-2)', color: 'var(--ink-2)', borderRadius: 'var(--r-md)' }
          }
        >
          {labelOf(it)}
        </span>
      ))}
    </div>
  );
}

export default function AboutInterests({ interests, lang }: AboutInterestsProps): JSX.Element {
  const t = getLabels(lang);
  const now = interests.filter((it) => !isPastInterest(it));
  const past = interests.filter(isPastInterest);
  return (
    <div>
      <AboutSectionTitle>{t('hobbiesInterests')}</AboutSectionTitle>
      {past.length === 0 ? (
        <Chips items={now} past={false} />
      ) : (
        <dl className="grid grid-cols-[4.5rem_1fr] gap-x-3 gap-y-3 items-baseline">
          {now.length > 0 && (
            <>
              <dt className="meta">{t('interestsNow')}</dt>
              <dd>
                <Chips items={now} past={false} />
              </dd>
            </>
          )}
          <dt className="meta">{t('interestsPast')}</dt>
          <dd>
            <Chips items={past} past />
          </dd>
        </dl>
      )}
    </div>
  );
}
