import francesLessons from '../lessons/frances.json';
import japonesLessons from '../lessons/japones.json';
import coreanoLessons from '../lessons/coreano.json';
import mandarimLessons from '../lessons/mandarim.json';
import allDialogsRaw from '../dialogs/dialogs.json';
import type {
  LanguageCode,
  LanguageMeta,
  LessonUnit,
  ProficiencyLevel,
  ScriptedDialog,
} from '../types/language';

export const LANGUAGES: Record<LanguageCode, LanguageMeta> = {
  fr: {
    code: 'fr',
    bcp47: 'fr-FR',
    name: 'Francês',
    nativeName: 'Français',
    city: 'Paris',
    tutorName: 'Camille',
    tutorRole: 'Tutora nativa em Paris',
    tutorGreeting: "Bonjour ! On pratique votre français aujourd'hui ?",
    tutorGreetingReading: 'bôn-jur! ôn pra-ti-que vô-trê frãn-cé ô-jur-dui?',
    tutorGreetingPt: 'Bom dia! Vamos praticar o seu francês hoje?',
    image: '/images/lang_french.jpg',
    scriptNote: 'Alfabeto latino com liaisons e vogais nasais',
    accentHex: '#1D4ED8',
  },
  ja: {
    code: 'ja',
    bcp47: 'ja-JP',
    name: 'Japonês',
    nativeName: '日本語',
    city: 'Kyoto',
    tutorName: 'Kenji',
    tutorRole: 'Tutor nativo em Kyoto',
    tutorGreeting: 'こんにちは！今日はどんな場面を練習しますか？',
    tutorGreetingReading: 'Konnichiwa! Kyou wa donna bamen o renshuu shimasu ka?',
    tutorGreetingPt: 'Olá! Qual situação vamos praticar hoje?',
    image: '/images/lang_japanese.jpg',
    scriptNote: 'Hiragana, Katakana e Kanji com leitura romaji',
    accentHex: '#B91C1C',
  },
  ko: {
    code: 'ko',
    bcp47: 'ko-KR',
    name: 'Coreano',
    nativeName: '한국어',
    city: 'Seul',
    tutorName: 'Min-ji',
    tutorRole: 'Tutora nativa em Seul',
    tutorGreeting: '안녕하세요! 오늘 어떤 주제로 이야기해 볼까요?',
    tutorGreetingReading: 'Annyeonghaseyo! Oneul eotteon jujero iyagihae bolkkayo?',
    tutorGreetingPt: 'Olá! Sobre qual tema vamos conversar hoje?',
    image: '/images/lang_korean.jpg',
    scriptNote: 'Hangul silábico com guia de romanização',
    accentHex: '#0F766E',
  },
  zh: {
    code: 'zh',
    bcp47: 'zh-CN',
    name: 'Mandarim',
    nativeName: '中文',
    city: 'Xangai',
    tutorName: 'Mei',
    tutorRole: 'Tutora nativa em Xangai',
    tutorGreeting: '你好！今天想练习点餐、旅行还是日常聊天？',
    tutorGreetingReading: 'Nǐ hǎo! Jīntiān xiǎng liànxí diǎncān, lǚxíng háishi rìcháng liáotiān?',
    tutorGreetingPt: 'Olá! Hoje quer praticar pedidos, viagem ou conversa do dia a dia?',
    image: '/images/lang_mandarin.jpg',
    scriptNote: 'Hanzi simplificado com Pinyin e 4 tons',
    accentHex: '#9A3412',
  },
};

export const LANGUAGE_LIST: LanguageMeta[] = [
  LANGUAGES.fr,
  LANGUAGES.ja,
  LANGUAGES.ko,
  LANGUAGES.zh,
];

export const LEVEL_LABELS: Record<ProficiencyLevel, {label: string; code: string}> = {
  iniciante: {label: 'Iniciante', code: 'A1'},
  basico: {label: 'Básico', code: 'A2'},
  intermediario: {label: 'Intermediário', code: 'B1'},
};

export const ALL_LESSONS: LessonUnit[] = [
  ...(francesLessons as LessonUnit[]),
  ...(japonesLessons as LessonUnit[]),
  ...(coreanoLessons as LessonUnit[]),
  ...(mandarimLessons as LessonUnit[]),
];

export const ALL_DIALOGS: ScriptedDialog[] = allDialogsRaw as ScriptedDialog[];

export function getLessonsForLanguage(language: LanguageCode): LessonUnit[] {
  return ALL_LESSONS.filter((l) => l.language === language).sort((a, b) => a.order - b.order);
}

export function getDialogsForLanguage(language: LanguageCode): ScriptedDialog[] {
  return ALL_DIALOGS.filter((d) => d.language === language);
}

export interface SprintQuestion {
  id: string;
  language: LanguageCode;
  mode: 'speak' | 'listen';
  promptPt: string;
  targetText: string;
  reading: string;
  acceptedVariants?: string[];
  options?: {label: string; isCorrect: boolean}[];
}

export const SPRINT_QUESTIONS: Record<LanguageCode, SprintQuestion[]> = {
  fr: [
    {
      id: 'sp-fr-1',
      language: 'fr',
      mode: 'speak',
      promptPt: "Fale em francês: 'Bom dia, tudo bem?'",
      targetText: 'Bonjour, comment allez-vous',
      reading: 'bôn-jur, co-mãn ta-lê vu',
      acceptedVariants: ['Bonjour comment allez vous', 'Bonjour ça va'],
    },
    {
      id: 'sp-fr-2',
      language: 'fr',
      mode: 'listen',
      promptPt: 'Ouça o áudio e escolha o significado correto:',
      targetText: "L'addition s'il vous plaît",
      reading: 'la-di-ci-ôn sil vu plé',
      options: [
        {label: 'A conta, por favor', isCorrect: true},
        {label: 'Onde fica o hotel?', isCorrect: false},
        {label: 'Boa viagem!', isCorrect: false},
      ],
    },
    {
      id: 'sp-fr-3',
      language: 'fr',
      mode: 'speak',
      promptPt: "Fale em francês: 'Muito obrigado, até logo'",
      targetText: 'Merci beaucoup, à bientôt',
      reading: 'mer-ci bô-cu, á bi-ãn-tô',
      acceptedVariants: ['Merci beaucoup a bientot'],
    },
    {
      id: 'sp-fr-4',
      language: 'fr',
      mode: 'listen',
      promptPt: 'O que o falante acabou de pedir?',
      targetText: 'Je voudrais un verre deau',
      reading: "Je voudrais un verre d'eau",
      options: [
        {label: 'Um copo de água', isCorrect: true},
        {label: 'Um bilhete de trem', isCorrect: false},
        {label: 'Uma mesa no terraço', isCorrect: false},
      ],
    },
    {
      id: 'sp-fr-5',
      language: 'fr',
      mode: 'speak',
      promptPt: "Fale em francês: 'Com licença, onde fica o metrô?'",
      targetText: 'Excusez-moi, où est le métro',
      reading: 'eks-cu-zê moá, u é lê mê-trô',
      acceptedVariants: ['Excusez moi ou est le metro'],
    },
  ],
  ja: [
    {
      id: 'sp-ja-1',
      language: 'ja',
      mode: 'speak',
      promptPt: "Fale em japonês: 'Muito obrigado'",
      targetText: 'ありがとうございます',
      reading: 'Arigatou gozaimasu',
      acceptedVariants: ['arigatou gozaimasu', 'arigato gozaimasu'],
    },
    {
      id: 'sp-ja-2',
      language: 'ja',
      mode: 'listen',
      promptPt: 'Ouça o áudio em japonês e selecione a tradução:',
      targetText: 'お会計をお願いします',
      reading: 'Okaikei o onegaishimasu',
      options: [
        {label: 'A conta, por favor', isCorrect: true},
        {label: 'Bom dia a todos', isCorrect: false},
        {label: 'Onde fica a saída?', isCorrect: false},
      ],
    },
    {
      id: 'sp-ja-3',
      language: 'ja',
      mode: 'speak',
      promptPt: "Fale em japonês: 'Com licença, um chá por favor'",
      targetText: 'すみません、お茶をください',
      reading: 'Sumimasen, ocha o kudasai',
      acceptedVariants: ['sumimasen ocha o kudasai', 'すみませんおちゃをください'],
    },
    {
      id: 'sp-ja-4',
      language: 'ja',
      mode: 'listen',
      promptPt: 'O que esta expressão significa?',
      targetText: 'とてもおいしいです',
      reading: 'Totemo oishii desu',
      options: [
        {label: 'Está muito delicioso', isCorrect: true},
        {label: 'Cheguei atrasado', isCorrect: false},
        {label: 'Vou para a estação', isCorrect: false},
      ],
    },
    {
      id: 'sp-ja-5',
      language: 'ja',
      mode: 'speak',
      promptPt: "Fale em japonês: 'Prazer em conhecer você'",
      targetText: 'はじめまして',
      reading: 'Hajimemashite',
      acceptedVariants: ['hajimemashite', '初めまして'],
    },
  ],
  ko: [
    {
      id: 'sp-ko-1',
      language: 'ko',
      mode: 'speak',
      promptPt: "Fale em coreano: 'Olá / Tudo bem?'",
      targetText: '안녕하세요',
      reading: 'Annyeonghaseyo',
      acceptedVariants: ['annyeonghaseyo'],
    },
    {
      id: 'sp-ko-2',
      language: 'ko',
      mode: 'listen',
      promptPt: 'Ouça o áudio em coreano e escolha o significado:',
      targetText: '이거 얼마예요',
      reading: 'Igeo eolmayeyo?',
      options: [
        {label: 'Quanto custa isto?', isCorrect: true},
        {label: 'Onde fica o metrô?', isCorrect: false},
        {label: 'Até amanhã!', isCorrect: false},
      ],
    },
    {
      id: 'sp-ko-3',
      language: 'ko',
      mode: 'speak',
      promptPt: "Fale em coreano: 'Muito obrigado'",
      targetText: '정말 감사합니다',
      reading: 'Jeongmal gamsahamnida',
      acceptedVariants: ['jeongmal gamsahamnida', '감사합니다'],
    },
    {
      id: 'sp-ko-4',
      language: 'ko',
      mode: 'listen',
      promptPt: 'O que o cliente disse?',
      targetText: '네 여기서 마실게요',
      reading: 'Ne, yeogiseo masilgeyo',
      options: [
        {label: 'Sim, vou beber aqui', isCorrect: true},
        {label: 'Quero cancelar o pedido', isCorrect: false},
        {label: 'Não gosto de café', isCorrect: false},
      ],
    },
    {
      id: 'sp-ko-5',
      language: 'ko',
      mode: 'speak',
      promptPt: "Fale em coreano: 'Um café gelado, por favor'",
      targetText: '아이스 커피 주세요',
      reading: 'Aiseu keopi juseyo',
      acceptedVariants: ['aiseu keopi juseyo'],
    },
  ],
  zh: [
    {
      id: 'sp-zh-1',
      language: 'zh',
      mode: 'speak',
      promptPt: "Fale em mandarim: 'Olá, muito prazer'",
      targetText: '你好，很高兴认识你',
      reading: 'Nǐ hǎo, hěn gāoxìng rènshi nǐ',
      acceptedVariants: ['ni hao hen gaoxing renshi ni'],
    },
    {
      id: 'sp-zh-2',
      language: 'zh',
      mode: 'listen',
      promptPt: 'Ouça o áudio em mandarim e identifique o sentido:',
      targetText: '请问这个多少钱',
      reading: 'Qǐngwèn zhège duōshao qián?',
      options: [
        {label: 'Com licença, quanto custa isto?', isCorrect: true},
        {label: 'Qual é o seu nome?', isCorrect: false},
        {label: 'Onde fica o restaurante?', isCorrect: false},
      ],
    },
    {
      id: 'sp-zh-3',
      language: 'zh',
      mode: 'speak',
      promptPt: "Fale em mandarim: 'Por favor, fale mais devagar'",
      targetText: '请说慢一点',
      reading: 'Qǐng shuō màn yìdiǎn',
      acceptedVariants: ['qing shuo man yidian'],
    },
    {
      id: 'sp-zh-4',
      language: 'zh',
      mode: 'listen',
      promptPt: 'Qual pedido foi feito em mandarim?',
      targetText: '我要一杯热茶谢谢',
      reading: 'Wǒ yào yì bēi rè chá, xièxie',
      options: [
        {label: 'Quero uma xícara de chá quente, obrigado', isCorrect: true},
        {label: 'Quero dois pratos frios', isCorrect: false},
        {label: 'Preciso de um táxi agora', isCorrect: false},
      ],
    },
    {
      id: 'sp-zh-5',
      language: 'zh',
      mode: 'speak',
      promptPt: "Fale em mandarim: 'Eu estou aprendendo chinês'",
      targetText: '我正在学中文',
      reading: 'Wǒ zhèngzài xué Zhōngwén',
      acceptedVariants: ['wo zhengzai xue zhongwen'],
    },
  ],
};

export interface RewardMilestone {
  id: string;
  title: string;
  description: string;
  requirementLabel: string;
  rewardXp: number;
  grantsShield?: boolean;
  isUnlocked: (params: {
    streakDays: number;
    completedLessons: number;
    offlineCount: number;
    avgPronunciation: number;
    bestSprintScore: number;
    dailyXp: number;
    dailyGoalXp: number;
  }) => boolean;
}

export const REWARD_MILESTONES: RewardMilestone[] = [
  {
    id: 'rw-first-goal',
    title: 'Meta Diária Cumprida',
    description: 'Atinja sua meta diária de XP para consolidar o hábito de estudo.',
    requirementLabel: 'Meta de hoje concluída',
    rewardXp: 25,
    isUnlocked: (p) => p.dailyXp >= p.dailyGoalXp,
  },
  {
    id: 'rw-streak-3',
    title: 'Ritmo Constante (3 dias)',
    description: 'Estude 3 dias seguidos e ganhe um Escudo de Ofensiva extra.',
    requirementLabel: '3+ dias seguidos',
    rewardXp: 40,
    grantsShield: true,
    isUnlocked: (p) => p.streakDays >= 3,
  },
  {
    id: 'rw-pronunciation-85',
    title: 'Dicção Nítida',
    description: 'Mantenha média igual ou superior a 85% nos exercícios de voz.',
    requirementLabel: 'Média vocal ≥ 85%',
    rewardXp: 50,
    isUnlocked: (p) => p.avgPronunciation >= 85,
  },
  {
    id: 'rw-offline-ready',
    title: 'Viajante Offline',
    description: 'Salve pelo menos 2 lições ou diálogos para praticar sem internet.',
    requirementLabel: '2+ pacotes offline',
    rewardXp: 30,
    isUnlocked: (p) => p.offlineCount >= 2,
  },
  {
    id: 'rw-sprint-master',
    title: 'Velocista Poliglota',
    description: 'Conclua um Desafio Rápido somando 60 pontos ou mais em 60 segundos.',
    requirementLabel: '60+ pts no Sprint',
    rewardXp: 45,
    isUnlocked: (p) => p.bestSprintScore >= 60,
  },
  {
    id: 'rw-streak-7',
    title: 'Semana Impecável (7 dias)',
    description: 'Uma semana inteira de prática consistente em francês ou línguas asiáticas.',
    requirementLabel: '7+ dias seguidos',
    rewardXp: 100,
    grantsShield: true,
    isUnlocked: (p) => p.streakDays >= 7,
  },
];

export interface LeaderboardEntry {
  id: string;
  name: string;
  focusLanguage: string;
  streakDays: number;
  dailyXp: number;
  isCurrentUser?: boolean;
}

export function getLeagueInfo(totalXp: number): {
  leagueName: string;
  nextLeagueName: string;
  xpForNext: number;
} {
  if (totalXp >= 1200) {
    return {leagueName: 'Liga Safira', nextLeagueName: 'Mestre Poliglota', xpForNext: 2000};
  }
  if (totalXp >= 600) {
    return {leagueName: 'Liga Lótus', nextLeagueName: 'Liga Safira', xpForNext: 1200};
  }
  if (totalXp >= 250) {
    return {leagueName: 'Liga Ouro', nextLeagueName: 'Liga Lótus', xpForNext: 600};
  }
  if (totalXp >= 100) {
    return {leagueName: 'Liga Prata', nextLeagueName: 'Liga Ouro', xpForNext: 250};
  }
  return {leagueName: 'Liga Bronze', nextLeagueName: 'Liga Prata', xpForNext: 100};
}

export function getDailyLeaderboard(
  userDailyXp: number,
  userStreak: number,
  displayName: string,
  selectedLanguage: LanguageCode
): LeaderboardEntry[] {
  const daySeed = new Date().getDate();
  const peers: LeaderboardEntry[] = [
    {id: 'p1', name: 'Helena Duarte', focusLanguage: 'Francês · Japonês', streakDays: 14, dailyXp: 145 + (daySeed % 20)},
    {id: 'p2', name: 'Mateus Sato', focusLanguage: 'Japonês', streakDays: 11, dailyXp: 118 + (daySeed % 15)},
    {id: 'p3', name: 'Clara Monteiro', focusLanguage: 'Coreano · Francês', streakDays: 9, dailyXp: 92 + (daySeed % 12)},
    {id: 'p4', name: 'Rafael Lin', focusLanguage: 'Mandarim', streakDays: 6, dailyXp: 68 + (daySeed % 10)},
    {id: 'p5', name: 'Beatriz Laurent', focusLanguage: 'Francês', streakDays: 5, dailyXp: 46 + (daySeed % 8)},
    {id: 'p6', name: 'Thiago Park', focusLanguage: 'Coreano', streakDays: 4, dailyXp: 30 + (daySeed % 6)},
    {id: 'p7', name: 'Sofia Chen', focusLanguage: 'Mandarim · Japonês', streakDays: 2, dailyXp: 15 + (daySeed % 5)},
    {
      id: 'current-user',
      name: displayName.trim() || 'Você',
      focusLanguage: LANGUAGES[selectedLanguage].name,
      streakDays: userStreak,
      dailyXp: userDailyXp,
      isCurrentUser: true,
    },
  ];

  return peers.sort((a, b) => {
    if (b.dailyXp !== a.dailyXp) return b.dailyXp - a.dailyXp;
    return a.isCurrentUser ? -1 : 1;
  });
}
