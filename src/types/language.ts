export type LanguageCode = 'fr' | 'ja' | 'ko' | 'zh';

export type ProficiencyLevel = 'iniciante' | 'basico' | 'intermediario';

export type NavTab = 'trilha' | 'dialogos' | 'desafio' | 'conversa' | 'ranking';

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

export type ExerciseKind = 'speak' | 'build' | 'listen_choice';

export interface ExerciseItem {
  id: string;
  kind: ExerciseKind;
  promptPt: string;
  targetText: string;
  reading: string;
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

export interface WeakPhraseRecord {
  id: string;
  language: LanguageCode;
  targetText: string;
  reading: string;
  meaningPt: string;
  lastAccuracy: number;
  attempts: number;
  updatedAt: string;
}

export interface ReminderSettings {
  enabled: boolean;
  preferredTime: string;
  streakGuard: boolean;
  weakPhraseReview: boolean;
  lastNotifiedDate: string | null;
}

export interface UserProgress {
  displayName: string;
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
  weakPhrases: WeakPhraseRecord[];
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
