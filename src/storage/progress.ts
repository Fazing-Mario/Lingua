import {ALL_DIALOGS, ALL_LESSONS} from '../data/curriculum';
import type {LanguageCode, ProficiencyLevel, ReviewCard, UserProgress} from '../types/language';
import {markWeakPronunciation} from './review';

const STORAGE_KEY = 'parle_ori_progress_v1';
const OFFLINE_CACHE_NAME = 'parle-ori-offline-packs-v1';

export function getTodayKey(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getDaysAgoKey(daysAgo: number): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return getTodayKey(d);
}

export function createDefaultProgress(): UserProgress {
  const today = getTodayKey();
  return {
    selectedLanguage: 'fr',
    selectedLevel: 'iniciante',
    totalXp: 0,
    dailyXp: 0,
    dailyGoalXp: 60,
    dailyXpDate: today,
    streakDays: 0,
    longestStreak: 0,
    streakShields: 1,
    lastStudyDate: null,
    completedLessonIds: [],
    completedDialogIds: [],
    offlinePackIds: ['fr-a1-cafe', 'ja-a1-saudacoes'],
    claimedRewardIds: [],
    pronunciationScores: [],
    bestSprintScore: 0,
    studyHistory: {},
    reviewCards: [],
    reviewsDone: 0,
    reminders: {
      enabled: false,
      preferredTime: '19:30',
      streakGuard: true,
      weakPhraseReview: true,
      lastNotifiedDate: null,
    },
  };
}

export function loadProgress(): UserProgress {
  const fallback = createDefaultProgress();
  if (typeof window === 'undefined') return fallback;

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<UserProgress> & {
      weakPhrases?: Array<{
        id: string;
        language: LanguageCode;
        targetText: string;
        reading: string;
        meaningPt: string;
        lastAccuracy: number;
      }>;
    };
    const today = getTodayKey();
    const sameDay = parsed.dailyXpDate === today;

    // Campos de versões antigas que não existem mais
    const {weakPhrases, displayName: _displayName, ...rest} = parsed as typeof parsed & {displayName?: string};

    return {
      ...fallback,
      ...rest,
      dailyXp: sameDay ? (parsed.dailyXp ?? 0) : 0,
      dailyXpDate: today,
      reminders: {
        ...fallback.reminders,
        ...(parsed.reminders ?? {}),
      },
      studyHistory: parsed.studyHistory ?? {},
      reviewCards: Array.isArray(parsed.reviewCards)
        ? parsed.reviewCards
        : migrateWeakPhrases(weakPhrases, today),
      reviewsDone: parsed.reviewsDone ?? 0,
      completedLessonIds: Array.isArray(parsed.completedLessonIds) ? parsed.completedLessonIds : [],
      completedDialogIds: Array.isArray(parsed.completedDialogIds) ? parsed.completedDialogIds : [],
      offlinePackIds: Array.isArray(parsed.offlinePackIds) ? parsed.offlinePackIds : fallback.offlinePackIds,
      claimedRewardIds: Array.isArray(parsed.claimedRewardIds) ? parsed.claimedRewardIds : [],
      pronunciationScores: Array.isArray(parsed.pronunciationScores) ? parsed.pronunciationScores : [],
    };
  } catch {
    return fallback;
  }
}

/** Versões antigas guardavam só as "frases fracas"; viram cartões para revisar hoje. */
function migrateWeakPhrases(
  weak: Array<{id: string; language: LanguageCode; targetText: string; reading: string; meaningPt: string; lastAccuracy: number}> | undefined,
  today: string
): ReviewCard[] {
  if (!Array.isArray(weak)) return [];
  return weak.map((w) => ({
    id: w.id,
    language: w.language,
    targetText: w.targetText,
    reading: w.reading,
    meaningPt: w.meaningPt,
    box: 0,
    dueDate: today,
    reps: 0,
    lapses: 0,
    lastReviewed: null,
    lastAccuracy: w.lastAccuracy,
  }));
}

export function saveProgress(progress: UserProgress): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Storage quota exceeded or restricted mode
  }
}

export function applyXpGain(progress: UserProgress, xpDelta: number): UserProgress {
  if (xpDelta <= 0) return progress;
  const today = getTodayKey();
  const yesterday = getDaysAgoKey(1);

  let nextStreak = progress.streakDays;
  if (progress.lastStudyDate === today) {
    nextStreak = Math.max(1, progress.streakDays);
  } else if (progress.lastStudyDate === yesterday) {
    nextStreak = progress.streakDays + 1;
  } else if (progress.lastStudyDate !== null && progress.streakDays > 0 && progress.streakShields > 0) {
    // Check if missed only 1 day (2 days ago) -> shield protects streak
    const twoDaysAgo = getDaysAgoKey(2);
    if (progress.lastStudyDate === twoDaysAgo) {
      nextStreak = progress.streakDays + 1;
    } else {
      nextStreak = 1;
    }
  } else {
    nextStreak = 1;
  }

  const usedShield =
    progress.lastStudyDate === getDaysAgoKey(2) &&
    progress.streakDays > 0 &&
    progress.streakShields > 0;

  const dailyXp = (progress.dailyXpDate === today ? progress.dailyXp : 0) + xpDelta;
  const totalXp = progress.totalXp + xpDelta;
  const longestStreak = Math.max(progress.longestStreak, nextStreak);
  const studyHistory = {
    ...progress.studyHistory,
    [today]: (progress.studyHistory[today] ?? 0) + xpDelta,
  };

  return {
    ...progress,
    totalXp,
    dailyXp,
    dailyXpDate: today,
    streakDays: nextStreak,
    longestStreak,
    streakShields: usedShield ? progress.streakShields - 1 : progress.streakShields,
    lastStudyDate: today,
    studyHistory,
  };
}

export function recordPronunciationAttempt(
  progress: UserProgress,
  item: {
    id: string;
    language: LanguageCode;
    targetText: string;
    reading: string;
    meaningPt: string;
    acceptedVariants?: string[];
    phoneticTip?: string;
    accuracy: number;
  }
): UserProgress {
  const scores = [...progress.pronunciationScores, item.accuracy].slice(-40);
  const {accuracy, ...seed} = item;
  return {
    ...progress,
    pronunciationScores: scores,
    reviewCards: markWeakPronunciation(progress.reviewCards, seed, accuracy),
  };
}

export async function syncOfflinePackToCache(packId: string, save: boolean): Promise<boolean> {
  if (typeof window === 'undefined' || !('caches' in window)) return true;
  try {
    const cache = await window.caches.open(OFFLINE_CACHE_NAME);
    const cacheUrl = new URL(`/offline-packs/${packId}.json`, window.location.origin).toString();

    if (!save) {
      await cache.delete(cacheUrl);
      return true;
    }

    const lesson = ALL_LESSONS.find((l) => l.id === packId);
    const dialog = ALL_DIALOGS.find((d) => d.id === packId);
    const payload = lesson || dialog;
    if (!payload) return false;

    const response = new Response(JSON.stringify(payload), {
      headers: {
        'Content-Type': 'application/json',
        'X-Cached-At': new Date().toISOString(),
      },
    });
    await cache.put(cacheUrl, response);
    return true;
  } catch {
    return false;
  }
}

export function getAveragePronunciation(scores: number[]): number {
  if (!scores.length) return 0;
  const sum = scores.reduce((acc, v) => acc + v, 0);
  return Math.round(sum / scores.length);
}

export function getNextLevelRecommendation(
  completedCount: number,
  currentLevel: ProficiencyLevel
): string {
  if (completedCount === 0) return 'Comece pela lição 1 com áudio guiado.';
  if (currentLevel === 'iniciante' && completedCount >= 2) {
    return 'Você já pode testar o nível Básico (A2) ou um diálogo guiado.';
  }
  return 'Continue alternando lições de voz com o Desafio de 60s para fixação.';
}
