import type { Profile } from './profile.model';

// 홈 카드 뒷면 — 챗코가(사업) 면. 2027-01 명함과 같은 말을 쓴다.
// 문구의 원본은 명함 소개 페이지(https://chatgptkrguide.com/card)다. 그쪽을 고치면 여기도 맞춘다.
// 그 페이지에 없는 언어(ru)는 영어로 채운다.
const COMMON = {
  email: 'chatgptkrguide@gmail.com',
  photo: '/chatkoga-symbol.png',
};
const CARD_URL = 'https://chatgptkrguide.com/card';

export const DEV_PROFILES: Record<string, Profile> = {
  ko: {
    ...COMMON,
    name: '챗코가',
    tagline: 'AI 강의, 업무 자동화, 웹·앱 개발\n대표 여준수',
    interests: [],
    intro: [
      '한 칸 앞에서 알려 드립니다.',
      'AI를 쉬운 말로 알려 드리고, 반복하는 일을 자동화하고, 웹과 앱을 만듭니다.',
    ],
    flip: { open: '챗코가 보기', back: '여준수 보기' },
    region: '서울 노원구',
    link: { label: '챗코가 소개 보기', url: CARD_URL },
  },
  en: {
    ...COMMON,
    name: 'Chatkoga',
    tagline: 'AI lessons, business automation, websites and apps\nJunsu Yeo, Founder',
    interests: [],
    intro: [
      'I teach AI from just one step ahead.',
      'I teach AI in plain words, automate repetitive work, and build websites and apps.',
    ],
    flip: { open: 'See Chatkoga, my business', back: 'Back to Junsu Yeo' },
    region: 'Nowon-gu, Seoul',
    link: { label: 'More about Chatkoga', url: CARD_URL },
  },
  ja: {
    ...COMMON,
    name: 'Chatkoga',
    tagline: 'AI講座、業務の自動化、ウェブサイト・アプリ制作\n代表 ヨ・ジュンス',
    interests: [],
    intro: [
      '一歩先から、AIの使い方をお伝えします。',
      'AIをやさしい言葉で教え、くり返しの仕事を自動化し、ウェブサイトとアプリを作ります。',
    ],
    flip: { open: '事業「Chatkoga」を見る', back: 'プロフィールに戻る' },
    region: 'ソウル蘆原区',
    link: { label: 'Chatkogaの紹介を見る', url: CARD_URL },
  },
  zh: {
    ...COMMON,
    name: 'Chatkoga',
    tagline: 'AI 课程、业务自动化、网站与应用开发\n创始人 Junsu Yeo',
    interests: [],
    intro: [
      '比你早走一步，带你学 AI。',
      '我用通俗的话讲解 AI，把重复的工作自动化，也制作网站和应用。',
    ],
    flip: { open: '查看我的事业 Chatkoga', back: '返回个人介绍' },
    region: '首尔芦原区',
    link: { label: '查看 Chatkoga 介绍', url: CARD_URL },
  },
  es: {
    ...COMMON,
    name: 'Chatkoga',
    tagline: 'Clases de IA, automatización de tareas, sitios web y aplicaciones\nJunsu Yeo, fundador',
    interests: [],
    intro: [
      'Voy un paso por delante para enseñarte IA.',
      'Explico la IA con palabras sencillas, automatizo tareas repetitivas y creo sitios web y aplicaciones.',
    ],
    flip: { open: 'Ver Chatkoga, mi negocio', back: 'Volver a mi perfil' },
    region: 'Seúl, Corea del Sur',
    link: { label: 'Más sobre Chatkoga', url: CARD_URL },
  },
  fr: {
    ...COMMON,
    name: 'Chatkoga',
    tagline: 'Cours d’IA, automatisation des tâches, sites web et applications\nJunsu Yeo, fondateur',
    interests: [],
    intro: [
      'Un pas devant vous, pour vous guider dans l’IA.',
      'J’explique l’IA avec des mots simples, j’automatise les tâches répétitives et je crée des sites et des applications.',
    ],
    flip: { open: 'Voir Chatkoga, mon activité', back: 'Revenir à mon profil' },
    region: 'Séoul, Corée du Sud',
    link: { label: 'En savoir plus sur Chatkoga', url: CARD_URL },
  },
  de: {
    ...COMMON,
    name: 'Chatkoga',
    tagline: 'KI-Kurse, Automatisierung von Abläufen, Websites und Apps\nJunsu Yeo, Gründer',
    interests: [],
    intro: [
      'Nur einen Schritt voraus – so erkläre ich Ihnen KI.',
      'Ich erkläre KI in einfachen Worten, automatisiere wiederkehrende Arbeit und entwickle Websites und Apps.',
    ],
    flip: { open: 'Chatkoga, mein Unternehmen', back: 'Zurück zu meinem Profil' },
    region: 'Seoul, Südkorea',
    link: { label: 'Mehr über Chatkoga', url: CARD_URL },
  },
  pt: {
    ...COMMON,
    name: 'Chatkoga',
    tagline: 'Aulas de IA, automação de tarefas, sites e aplicativos\nJunsu Yeo, fundador',
    interests: [],
    intro: [
      'Um passo à frente, para ensinar IA a você.',
      'Explico IA com palavras simples, automatizo tarefas repetitivas e crio sites e aplicativos.',
    ],
    flip: { open: 'Ver a Chatkoga, meu negócio', back: 'Voltar ao meu perfil' },
    region: 'Seul, Coreia do Sul',
    link: { label: 'Mais sobre a Chatkoga', url: CARD_URL },
  },
};

export function devProfileFor(lang: string): Profile {
  return DEV_PROFILES[lang] ?? DEV_PROFILES.en;
}
