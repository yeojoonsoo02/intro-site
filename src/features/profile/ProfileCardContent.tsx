'use client';

import { Profile, isPastInterest } from './profile.model';
import SocialLinks from '@/features/social/SocialLinks';
import { useTranslation } from 'react-i18next';
import Image from 'next/image';
import { safeHref } from '@/lib/safeHref';

export default function ProfileCardContent({ profile, isDev }: { profile: Profile; isDev: boolean }) {
  const { t } = useTranslation();
  // 페이지의 h1은 앞면 이름 하나 — 뒷면(챗코가)은 h2로 둔다.
  const Heading = isDev ? 'h2' : 'h1';
  return (
    <div
      className={`
        w-full
        rounded-[20px] sm:rounded-[28px]
        border-[2px] sm:border-[3px]
        p-6 sm:p-8 md:p-10 flex flex-col items-center
        transition-transform duration-300
        group
        hover:scale-[1.02]
        will-change-transform
      `}
      style={{
        background: "var(--card-bg)",
        borderColor: "var(--border)",
        boxShadow: 'var(--card-shadow)',
        minHeight: undefined,
        color: "var(--foreground)",
        // 챗코가 면은 브랜드 초록 — 개인 면의 파랑과 나눈다.
        ...(isDev ? ({ "--primary": "#0E7861", "--card-rule": "#3FA28B" } as React.CSSProperties) : {}),
      }}
    >
      <div className="mb-4 sm:mb-5">
        <Image
          src={profile.photo}
          alt={isDev ? profile.name : t('profilePhoto', { defaultValue: 'profile photo' })}
          width={144}
          height={144}
          // 앞면 사진이 홈의 LCP다. 뒷면은 처음엔 안 보이니 미리 받지 않는다.
          preload={!isDev}
          sizes="(max-width: 640px) 120px, 144px"
          className={`
            w-[120px] h-[120px] sm:w-[144px] sm:h-[144px]
            rounded-full border-[4px] sm:border-[6px] border-[color:var(--primary)]
            object-cover shadow-lg
            transition-transform duration-300
            group-hover:scale-105
          `}
          style={{ background: "var(--background)" }}
        />
      </div>

      <Heading
        className="text-[1.75rem] sm:text-[2.1rem] font-extrabold tracking-tight mb-1.5 text-center break-keep max-w-full px-2"
        style={{ color: "var(--foreground)" }}
      >
        {profile.name}
      </Heading>

      <div
        className="text-[0.95rem] sm:text-[1.05rem] font-medium tracking-tight mb-4 text-center break-keep whitespace-pre-line max-w-full px-2"
        style={{ color: "var(--muted)" }}
      >
        {profile.tagline}
      </div>

      <div className="flex items-center justify-center gap-3 sm:gap-4 mb-4 sm:mb-6 flex-wrap">
        <a
          href={`mailto:${profile.email}`}
          className="flex items-center gap-1.5 transition-colors text-sm sm:text-base font-medium min-w-0 hover:opacity-80"
          style={{ color: "var(--muted)" }}
        >
          <svg width="18" height="18" fill="none" aria-hidden="true" className="shrink-0">
            <path d="M2 4.5A2.5 2.5 0 0 1 4.5 2h9A2.5 2.5 0 0 1 16 4.5v9A2.5 2.5 0 0 1 13.5 16h-9A2.5 2.5 0 0 1 2 13.5v-9Zm1.8.5 3.8 3.3a1 1 0 0 0 1.3 0l3.8-3.3" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
          <span className="break-all">{profile.email}</span>
        </a>
        <SocialLinks colored isDev={isDev} />
      </div>

      <div className="w-12 h-[2px] mx-auto my-4 sm:my-5" style={{ background: "var(--border)" }} />

      {/* 관심사 또는 기술 — chip 가운데 정렬, 라벨 없이 자체 형태로 의미 전달 */}
      <div className={profile.interests.length > 0 ? 'w-full mb-5 sm:mb-6' : 'hidden'}>
        <div className="flex flex-wrap justify-center gap-2">
          {profile.interests
            .filter(item => !isPastInterest(item))
            .map(item => {
              if (typeof item === 'string') {
                return { label: item.trim() };
              }
              if (
                typeof item === 'object' &&
                'label' in item &&
                typeof item.label === 'string'
              ) {
                return {
                  label: item.label.trim(),
                  url:
                    'url' in item && typeof item.url === 'string'
                      ? safeHref(item.url) // 안전하지 않은 주소면 링크 없는 칩으로
                      : undefined,
                };
              }
              return { label: '' };
            })
            .filter(item => item.label !== '')
            .map((item, idx) => {
              const baseClass = `
                rounded-full px-3 sm:px-4 py-1 sm:py-1.5
                text-[0.82rem] sm:text-[0.9rem] font-medium tracking-tight
                flex items-center break-keep max-w-full
                transition-colors
              `;
              if (!item.url) {
                return (
                  <span
                    key={item.label + idx}
                    className={baseClass}
                    style={{
                      background: "color-mix(in srgb, var(--foreground) 8%, transparent)",
                      color: "color-mix(in srgb, var(--foreground) 75%, transparent)",
                      border: "1px solid var(--border)",
                    }}
                  >
                    {item.label}
                  </span>
                );
              }
              return (
                <a
                  key={item.label + idx}
                  href={item.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`${baseClass} hover:opacity-80`}
                  style={{
                    background: "color-mix(in srgb, var(--primary) 10%, transparent)",
                    color: "var(--foreground)",
                    border: "1px solid color-mix(in srgb, var(--primary) 25%, transparent)",
                  }}
                >
                  {item.label}
                </a>
              );
            })}
        </div>
        {/* 예전에 한 취미 — 칩 대신 한 줄의 흐린 글자로, 지금 취미보다 한 단계 낮게 */}
        {profile.interests.some(isPastInterest) && (
          <p
            className="mt-3 text-center text-[0.78rem] sm:text-[0.85rem] break-keep"
            style={{ color: "color-mix(in srgb, var(--foreground) 62%, transparent)" }}
          >
            <span className="font-medium">{t('interestsPast')}</span>
            {profile.interests
              .filter(isPastInterest)
              .map(item => (typeof item === 'string' ? item : item.label).trim())
              .filter(Boolean)
              .map(label => (
                <span key={label}> · {label}</span>
              ))}
          </p>
        )}
      </div>

      {/* 소개 — 라벨 제거, 문단별 border-left로 "리듬" 부여 */}
      <div
        className="w-full text-left mb-4 sm:mb-5 space-y-3 sm:space-y-4 text-[0.95rem] sm:text-[1.02rem] leading-[1.8] font-normal"
        style={{ color: "color-mix(in srgb, var(--foreground) 78%, transparent)" }}
      >
        {profile.intro.map((p, i) => (
          <p
            key={i}
            className="break-keep whitespace-pre-wrap overflow-wrap-anywhere pl-4"
            style={{ borderLeft: "3px solid var(--card-rule, var(--accent))" }}
          >
            {p}
          </p>
        ))}
      </div>

      {profile.link && (
        <a
          href={profile.link.url}
          target="_blank"
          rel="noopener noreferrer"
          className="w-full min-h-12 mb-4 px-4 py-2 rounded-lg flex items-center justify-center text-center font-bold break-keep transition-opacity hover:opacity-90"
          style={{ background: "var(--primary)", color: "#fff" }}
        >
          {profile.link.label}
          <span aria-hidden="true" className="ml-1.5">↗</span>
        </a>
      )}

      {/* 지역 */}
      <div
        className="mt-2 sm:mt-3 text-[0.82rem] sm:text-[0.9rem] flex items-center justify-center font-medium"
        style={{ color: "var(--muted)" }}
      >
        <span className="mr-1.5" aria-hidden>📍</span>
        {profile.region}
      </div>
    </div>
  );
}
