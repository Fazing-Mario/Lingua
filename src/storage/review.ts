import type {
  DialogTurn,
  ExerciseItem,
  LanguageCode,
  ReviewCard,
  ReviewGrade,
  ScriptedDialog,
  LessonUnit,
} from '../types/language';

/**
 * Revisão espaçada (sistema de caixas de Leitner).
 *
 * Cada frase aprendida vira um cartão. A caixa define quantos dias faltam
 * para a próxima revisão: acertar move o cartão para a caixa seguinte
 * (intervalos cada vez maiores) e errar devolve o cartão para a caixa 0.
 */
export const BOX_INTERVAL_DAYS = [1, 3, 7, 15, 30, 60, 120];
export const MAX_BOX = BOX_INTERVAL_DAYS.length - 1;

/** Precisão de pronúncia abaixo da qual a frase volta para revisão hoje. */
export const WEAK_PRONUNCIATION_THRESHOLD = 85;

export function dateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDays(baseKey: string, days: number): string {
  const [y, m, d] = baseKey.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  date.setDate(date.getDate() + days);
  return dateKey(date);
}

export function todayKey(): string {
  return dateKey(new Date());
}

export function isDue(card: ReviewCard, today = todayKey()): boolean {
  return card.dueDate <= today;
}

export function getDueCards(
  cards: ReviewCard[],
  language?: LanguageCode,
  today = todayKey()
): ReviewCard[] {
  return cards
    .filter((c) => isDue(c, today) && (!language || c.language === language))
    .sort((a, b) => (a.dueDate === b.dueDate ? a.box - b.box : a.dueDate < b.dueDate ? -1 : 1));
}

/** Quantos dias até a próxima revisão para cada nota possível. */
export function previewIntervals(card: ReviewCard): Record<ReviewGrade, number> {
  return {
    again: 1,
    hard: Math.max(1, Math.round(BOX_INTERVAL_DAYS[card.box] / 2)),
    good: BOX_INTERVAL_DAYS[Math.min(MAX_BOX, card.box + 1)],
    easy: BOX_INTERVAL_DAYS[Math.min(MAX_BOX, card.box + 2)],
  };
}

export function gradeCard(card: ReviewCard, grade: ReviewGrade, today = todayKey()): ReviewCard {
  const intervals = previewIntervals(card);
  let box = card.box;
  if (grade === 'again') box = 0;
  if (grade === 'good') box = Math.min(MAX_BOX, card.box + 1);
  if (grade === 'easy') box = Math.min(MAX_BOX, card.box + 2);

  return {
    ...card,
    box,
    dueDate: addDays(today, intervals[grade]),
    reps: card.reps + 1,
    lapses: grade === 'again' ? card.lapses + 1 : card.lapses,
    lastReviewed: today,
  };
}

export function formatInterval(days: number): string {
  if (days === 1) return '1 dia';
  if (days < 30) return `${days} dias`;
  const months = Math.round(days / 30);
  return months === 1 ? '1 mês' : `${months} meses`;
}

export function getCardStage(card: ReviewCard): 'aprendendo' | 'fixando' | 'dominada' {
  if (card.box <= 1) return 'aprendendo';
  if (card.box <= 3) return 'fixando';
  return 'dominada';
}

/** Extrai o texto entre aspas de um enunciado como "Diga: 'Bom dia.'" */
function extractQuotedMeaning(promptPt: string): string | null {
  const match = promptPt.match(/['‘“"]([^'’”"]{2,})['’”"]/);
  return match ? match[1].trim() : null;
}

type CardSeed = Omit<ReviewCard, 'box' | 'dueDate' | 'reps' | 'lapses' | 'lastReviewed'>;

export function cardSeedsFromExercise(ex: ExerciseItem, language: LanguageCode): CardSeed[] {
  if (ex.kind === 'listen_choice') {
    // A frase ouvida é a pergunta; a resposta correta também vale revisar.
    const seeds: CardSeed[] = [];
    if (ex.meaningPt) {
      seeds.push({
        id: ex.id,
        language,
        targetText: ex.targetText,
        reading: ex.reading,
        meaningPt: ex.meaningPt,
        phoneticTip: ex.phoneticTip,
      });
    }
    const correct = ex.choices?.find((c) => c.isCorrect);
    // Só vira cartão se a alternativa correta estiver escrita no idioma-alvo
    // (em francês e em alguns exercícios as alternativas são em português).
    if (correct && correct.text !== ex.targetText && language !== 'fr' && /[\u3040-\u30ff\u4e00-\u9fff\uac00-\ud7af]/.test(correct.text)) {
      seeds.push({
        id: `${ex.id}-resp`,
        language,
        targetText: correct.text,
        reading: correct.reading,
        meaningPt: correct.meaningPt,
      });
    }
    return seeds;
  }

  return [
    {
      id: ex.id,
      language,
      targetText: ex.targetText,
      reading: ex.reading,
      meaningPt: ex.meaningPt || extractQuotedMeaning(ex.promptPt) || ex.promptPt,
      acceptedVariants: ex.acceptedVariants,
      phoneticTip: ex.phoneticTip,
    },
  ];
}

export function cardSeedsFromLesson(lesson: LessonUnit): CardSeed[] {
  return lesson.exercises.flatMap((ex) => cardSeedsFromExercise(ex, lesson.language));
}

export function cardSeedsFromDialog(dialog: ScriptedDialog): CardSeed[] {
  return dialog.turns
    .filter((t: DialogTurn) => t.speaker === 'user')
    .map((t) => ({
      id: `${dialog.id}-${t.id}`,
      language: dialog.language,
      targetText: t.text,
      reading: t.reading,
      meaningPt: t.translationPt,
      acceptedVariants: t.acceptedVariants,
      phoneticTip: t.hintPt,
    }));
}

/** Adiciona cartões novos (primeira revisão amanhã). Cartões existentes não mudam. */
export function addCards(cards: ReviewCard[], seeds: CardSeed[], today = todayKey()): ReviewCard[] {
  const known = new Set(cards.map((c) => c.id));
  const fresh = seeds
    .filter((s) => !known.has(s.id))
    .map<ReviewCard>((s) => ({
      ...s,
      box: 0,
      dueDate: addDays(today, 1),
      reps: 0,
      lapses: 0,
      lastReviewed: null,
    }));
  return fresh.length ? [...cards, ...fresh] : cards;
}

/** Pronúncia fraca: a frase volta para a caixa 0 e fica para revisar hoje. */
export function markWeakPronunciation(
  cards: ReviewCard[],
  seed: CardSeed,
  accuracy: number,
  today = todayKey()
): ReviewCard[] {
  const idx = cards.findIndex((c) => c.id === seed.id);
  if (accuracy >= WEAK_PRONUNCIATION_THRESHOLD) {
    if (idx < 0) return cards;
    const next = [...cards];
    next[idx] = {...next[idx], lastAccuracy: accuracy};
    return next;
  }
  if (idx < 0) {
    return [
      ...cards,
      {...seed, box: 0, dueDate: today, reps: 0, lapses: 0, lastReviewed: null, lastAccuracy: accuracy},
    ];
  }
  const next = [...cards];
  next[idx] = {...next[idx], box: 0, dueDate: today, lastAccuracy: accuracy};
  return next;
}

/** Contagem de revisões previstas para os próximos `days` dias (atrasadas contam hoje). */
export function getForecast(cards: ReviewCard[], days = 7, language?: LanguageCode, today = todayKey()) {
  return Array.from({length: days}, (_, i) => {
    const key = addDays(today, i);
    const count = cards.filter(
      (c) => (!language || c.language === language) && (i === 0 ? c.dueDate <= key : c.dueDate === key)
    ).length;
    return {key, count};
  });
}
