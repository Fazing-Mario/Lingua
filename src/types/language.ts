export type LanguageCode = 'fr' | 'ja' | 'ko' | 'zh';

export type ProficiencyLevel = 'iniciante' | 'basico' | 'intermediario';

export type NavTab = 'trilha' | 'revisao' | 'dialogos' | 'desafio' | 'conversa';

export interface LanguageMeta {
  code: LanguageCode;
  bcp47: string;
  name: string;
  nativeName: string;
  city: string;
  tutorName: string;
  tutorRole: string;
  tutorGreeting: string;
  tutorGreetingReading: string;
  tutorGreetingPt: string;
  image: string;
  scriptNote: string;
  accentHex: string;
}

export type TrackId = 'essencial' | 'viagem' | 'cotidiano' | 'conversa' | 'escrita' | 'pronuncia';

export interface TrackMeta {
  id: TrackId;
  title: string;
  description: string;
}

export type ExerciseKind = 'speak' | 'build' | 'listen_choice';

export interface ExerciseItem {
  id: string;
  kind: ExerciseKind;
  promptPt: string;
  targetText: string;
  reading: string;
  /** Significado da frase em português, usado nos cartões de revisão. */
  meaningPt?: string;
  /** Esconde a leitura (romaji, pinyin…) das alternativas até responder. */
  hideChoiceReading?: boolean;
  acceptedVariants?: string[];
  phoneticTip: string;
  tokens?: string[];
  choices?: {
    text: string;
    reading: string;
    meaningPt: string;
    isCorrect: boolean;
  }[];
}

export interface LessonUnit {
  id: string;
  language: LanguageCode;
  level: ProficiencyLevel;
  track: TrackId;
  order: number;
  title: string;
  scenario: string;
  durationMin: number;
  xpReward: number;
  sizeKb: number;
  exercises: ExerciseItem[];
}

export interface DialogTurn {
  id: string;
  speaker: 'partner' | 'user';
  partnerName?: string;
  text: string;
  reading: string;
  translationPt: string;
  acceptedVariants?: string[];
  hintPt?: string;
}

export interface ScriptedDialog {
  id: string;
  language: LanguageCode;
  level: ProficiencyLevel;
  title: string;
  location: string;
  summaryPt: string;
  xpReward: number;
  sizeKb: number;
  turns: DialogTurn[];
}

export type DiffTokenStatus = 'correct' | 'close' | 'wrong' | 'missing' | 'extra';

export interface DiffToken {
  expected?: string;
  spoken?: string;
  status: DiffTokenStatus;
}

export interface PronunciationComparison {
  accuracy: number;
  passed: boolean;
  tokens: DiffToken[];
  spokenClean: string;
  expectedClean: string;
  feedbackPt: string;
}

export type ReviewGrade = 'again' | 'hard' | 'good' | 'easy';

export interface ReviewCard {
  id: string;
  language: LanguageCode;
  targetText: string;
  reading: string;
  meaningPt: string;
  acceptedVariants?: string[];
  phoneticTip?: string;
  /** Caixa de Leitner: 0 = acabou de aprender, quanto maior mais espaçada. */
  box: number;
  /** Data (AAAA-MM-DD) da próxima revisão. */
  dueDate: string;
  reps: number;
  lapses: number;
  lastReviewed: string | null;
  lastAccuracy?: number;
}

export interface ReminderSettings {
  enabled: boolean;
  preferredTime: string;
  streakGuard: boolean;
  weakPhraseReview: boolean;
  lastNotifiedDate: string | null;
}

export interface UserProgress {
  selectedLanguage: LanguageCode;
  selectedLevel: ProficiencyLevel;
  totalXp: number;
  dailyXp: number;
  dailyGoalXp: number;
  dailyXpDate: string;
  streakDays: number;
  longestStreak: number;
  streakShields: number;
  lastStudyDate: string | null;
  completedLessonIds: string[];
  completedDialogIds: string[];
  offlinePackIds: string[];
  claimedRewardIds: string[];
  pronunciationScores: number[];
  bestSprintScore: number;
  studyHistory: Record<string, number>;
  reviewCards: ReviewCard[];
  reviewsDone: number;
  reminders: ReminderSettings;
}

export interface ChatTurn {
  id: string;
  role: 'user' | 'tutor';
  targetText: string;
  reading?: string;
  translationPt?: string;
  correctionPt?: string | null;
  spokenPrompt?: string;
  timestamp: string;
}
