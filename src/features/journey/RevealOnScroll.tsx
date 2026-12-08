'use client';

import { createContext, useContext, useEffect, useRef, useState } from 'react';

// 첫 화면에 보이는 항목은 숨겼다가 띄우지 않는다. 숨긴 채 내려보내면 자바스크립트가 뜬 뒤에야 보여서
// 폰에서 가장 큰 사진이 늦게 그려졌다(LCP 4.5초). 감싼 안쪽의 RevealOnScroll 은 처음부터 보인다.
const ImmediateContext = createContext(false);

export function RevealImmediate({ children }: { children: React.ReactNode }): JSX.Element {
  return <ImmediateContext.Provider value={true}>{children}</ImmediateContext.Provider>;
}

interface Props {
  children: React.ReactNode;
  /** 시기 카드 사이 차등 진입 (0~150ms 권장) */
  delay?: number;
  /** 사진은 더 큰 진입 동작이 어울려서 변형 적용 */
  variant?: 'soft' | 'bloom';
  className?: string;
}

/**
 * Intersection Observer 기반 스크롤 진입 애니메이션 래퍼.
 * 한 번 보이면 disconnect — 스크롤 다시 위로 가도 깜빡이지 않음.
 * prefers-reduced-motion 사용자에게는 처음부터 표시 — CSS(motion-reduce:)가 숨김 상태를 덮는다.
 */
export default function RevealOnScroll({
  children,
  delay = 0,
  variant = 'soft',
  className = '',
}: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const immediate = useContext(ImmediateContext);
  const [visible, setVisible] = useState(immediate);

  useEffect(() => {
    const el = ref.current;
    if (!el || immediate) return;
    const obs = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setVisible(true);
          obs.disconnect();
        }
      },
      { threshold: 0.15, rootMargin: '0px 0px -8% 0px' },
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [immediate]);

  const initial =
    variant === 'bloom'
      ? 'opacity-0 translate-y-4 scale-[0.97] blur-[6px]'
      : 'opacity-0 translate-y-3';
  const settled =
    'opacity-100 translate-y-0 scale-100 blur-0';

  return (
    <div
      ref={ref}
      style={{ transitionDelay: visible ? `${delay}ms` : '0ms' }}
      className={[
        'transition-all duration-[800ms] ease-[cubic-bezier(0.22,1,0.36,1)]',
        'motion-reduce:transition-none motion-reduce:transform-none',
        'motion-reduce:opacity-100 motion-reduce:translate-y-0 motion-reduce:scale-100 motion-reduce:blur-0',
        visible ? settled : initial,
        className,
      ].join(' ')}
    >
      {children}
    </div>
  );
}
