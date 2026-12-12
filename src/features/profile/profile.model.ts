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
  motivation?: string;
  values?: string[];
  goal?: string;
};
