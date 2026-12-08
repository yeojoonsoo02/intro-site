import Image from 'next/image';
import { JOURNEY_ITEMS } from './journey.data';

const FIRST_PHOTO = JOURNEY_ITEMS[0]?.photos[0];

export function Era({ children }: { children: React.ReactNode }): JSX.Element {
  return (
    <span
      className="meta block mb-2"
    >
      {children}
    </span>
  );
}

interface HeadingProps {
  children: React.ReactNode;
  size?: 'sm' | 'md' | 'lg';
}

export function Heading({ children, size = 'md' }: HeadingProps): JSX.Element {
  const cls =
    size === 'lg'
      ? 'text-xl sm:text-2xl'
      : size === 'sm'
      ? 'text-base sm:text-lg'
      : 'text-lg sm:text-xl';
  return (
    <h2
      className={`font-serif leading-tight ${cls}`}
      style={{ color: 'var(--ink)' }}
    >
      {children}
    </h2>
  );
}

export function Caption({ children }: { children: React.ReactNode }): JSX.Element {
  return (
    <p className="mt-2 text-[0.9375rem] leading-relaxed" style={{ color: 'var(--ink-2)' }}>
      {children}
    </p>
  );
}

export function Reflection({ children }: { children: React.ReactNode }): JSX.Element {
  return (
    <p
      className="mt-3 text-base leading-[1.7] intro-p"
      style={{ color: 'var(--ink)' }}
    >
      {children}
    </p>
  );
}

interface PhotoProps {
  src: string;
  alt: string;
  aspect: string;
  sizes: string;
}

/** 사진 한 장 — group hover로 미세 줌, sizes 정확히 부여 */
export function Photo({ src, alt, aspect, sizes }: PhotoProps): JSX.Element {
  return (
    <figure
      className={`relative ${aspect} overflow-hidden group`}
      style={{ background: 'var(--surface-2)', borderRadius: 'var(--r-md)' }}
    >
      <Image
        src={src}
        alt={alt}
        fill
        sizes={sizes}
        // 첫 사진은 폰 첫 화면에 보이는 가장 큰 요소(LCP)다. Next 16 은 priority 가 폐기 예정이고
        // fetchpriority 를 자동으로 붙이지 않아 둘 다 직접 준다.
        preload={src === FIRST_PHOTO}
        fetchPriority={src === FIRST_PHOTO ? 'high' : undefined}
        className="object-cover transition-transform duration-[700ms] ease-out group-hover:scale-[1.03] motion-reduce:transition-none motion-reduce:group-hover:scale-100"
      />
    </figure>
  );
}
