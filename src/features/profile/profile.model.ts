export type Interest =
  | string
  | {
      label: string;
      url: string;
      // true면 예전에 한 취미 — 화면에서 '지금' 줄과 따로 보인다
      past?: boolean;
    };

export function isPastInterest(it: Interest): boolean {
  return typeof it === 'object' && it !== null && it.past === true;
}

export type Profile = {
  name: string;
  tagline: string;
  email: string;
  photo: string;
  interests: Interest[];
  intro: string[];
  region: string;
  // 카드 아래 버튼 하나 (챗코가 면의 소개 페이지)
  link?: { label: string; url: string };
  // 카드를 뒤집는 버튼 글자 (open: 이 면 보기, back: 앞면으로)
  flip?: { open: string; back: string };
  motivation?: string;
  values?: string[];
  goal?: string;
};
