import {useEffect, useMemo, useRef, useState} from 'react';
import {
  CalendarDays,
  CheckCircle2,
  Eye,
  Flame,
  Gift,
  Mic,
  MicOff,
  RotateCcw,
  Shield,
  Turtle,
  Volume2,
} from 'lucide-react';
import {comparePronunciation} from '../correction/compare';
import {LANGUAGES, LANGUAGE_LIST, REWARD_MILESTONES} from '../data/curriculum';
import {VoiceRecognizer, isSpeechRecognitionSupported} from '../speech/recognition';
import {speakPhrase, stopSpeaking} from '../speech/synthesis';
import {getAveragePronunciation, getDaysAgoKey} from '../storage/progress';
import {
  formatInterval,
  getCardStage,
  getDueCards,
  getForecast,
  previewIntervals,
} from '../storage/review';
import type {
  LanguageCode,
  PronunciationComparison,
  ReviewCard,
  ReviewGrade,
  UserProgress,
} from '../types/language';
import {PronunciationDiffView} from './PronunciationDiffView';

const SESSION_SIZE = 20;
export const XP_PER_REVIEW = 3;

interface ReviewViewProps {
  progress: UserProgress;
  onGradeCard: (cardId: string, grade: ReviewGrade) => void;
  onFinishSession: (reviewed: number) => void;
  onSelectLanguage: (code: LanguageCode) => void;
  onClaimReward: (rewardId: string, xp: number, grantsShield: boolean) => void;
  onJumpToPractice: () => void;
}

const GRADE_BUTTONS: {grade: ReviewGrade; label: string; className: string}[] = [
  {grade: 'again', label: 'Errei', className: 'border-[#FECACA] text-[#B91C1C] hover:bg-[#FEF2F2]'},
  {grade: 'hard', label: 'Difícil', className: 'border-[#FDE68A] text-[#92400E] hover:bg-[#FFFBEB]'},
  {grade: 'good', label: 'Acertei', className: 'border-[#BFDBFE] text-[#1D4ED8] hover:bg-[#EFF6FF]'},
  {grade: 'easy', label: 'Fácil', className: 'border-[#A7F3D0] text-[#047857] hover:bg-[#ECFDF5]'},
];

function suggestGrade(accuracy: number): ReviewGrade {
  if (accuracy >= 95) return 'easy';
  if (accuracy >= 85) return 'good';
  if (accuracy >= 60) return 'hard';
  return 'again';
}

export function ReviewView({
  progress,
  onGradeCard,
  onFinishSession,
  onSelectLanguage,
  onClaimReward,
  onJumpToPractice,
}: ReviewViewProps) {
  const language = progress.selectedLanguage;
  const lang = LANGUAGES[language];
  const recognizerRef = useRef<VoiceRecognizer | null>(null);
  const speechSupported = useMemo(() => isSpeechRecognitionSupported(), []);

  // A fila da sessão é congelada ao começar, para que os cartões avaliados
  // (que saem de "vencidos") não mudem a ordem no meio da revisão.
  const [queue, setQueue] = useState<ReviewCard[] | null>(null);
  const [position, setPosition] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [reviewedCount, setReviewedCount] = useState(0);
  const [isListening, setIsListening] = useState(false);
  const [interim, setInterim] = useState('');
  const [micError, setMicError] = useState<string | null>(null);
  const [comparison, setComparison] = useState<PronunciationComparison | null>(null);

  const dueForLanguage = useMemo(
    () => getDueCards(progress.reviewCards, language),
    [progress.reviewCards, language]
  );
  const forecast = useMemo(
    () => getForecast(progress.reviewCards, 7, language),
    [progress.reviewCards, language]
  );
  const languageCards = progress.reviewCards.filter((c) => c.language === language);
  const stageCounts = languageCards.reduce(
    (acc, c) => {
      acc[getCardStage(c)] += 1;
      return acc;
    },
    {aprendendo: 0, fixando: 0, dominada: 0}
  );
  const hardestCards = [...languageCards]
    .filter((c) => c.lapses > 0 || (c.lastAccuracy ?? 100) < 85)
    .sort((a, b) => b.lapses - a.lapses || (a.lastAccuracy ?? 100) - (b.lastAccuracy ?? 100))
    .slice(0, 4);

  useEffect(() => {
    recognizerRef.current = new VoiceRecognizer();
    return () => {
      recognizerRef.current?.stop();
      stopSpeaking();
    };
  }, []);

  // Trocar de idioma encerra a sessão em andamento.
  useEffect(() => {
    setQueue(null);
  }, [language]);

  const currentCard = queue ? queue[position] : undefined;

  const resetCardState = () => {
    setRevealed(false);
    setInterim('');
    setMicError(null);
    setComparison(null);
    recognizerRef.current?.stop();
    setIsListening(false);
    stopSpeaking();
  };

  const startSession = () => {
    resetCardState();
    setQueue(dueForLanguage.slice(0, SESSION_SIZE));
    setPosition(0);
    setReviewedCount(0);
  };

  const play = (text: string, slow = false) =>
    speakPhrase(text, lang.bcp47, {rate: slow ? 0.7 : 0.95});

  const handleMic = () => {
    if (!currentCard) return;
    if (isListening) {
      recognizerRef.current?.stop();
      setIsListening(false);
      return;
    }
    setMicError(null);
    setInterim('');
    recognizerRef.current?.start(lang.bcp47, {
      onStart: () => setIsListening(true),
      onInterim: (text) => setInterim(text),
      onResult: (spoken) => {
        const result = comparePronunciation(
          spoken,
          currentCard.targetText,
          currentCard.language,
          currentCard.acceptedVariants
        );
        setComparison(result);
        setRevealed(true);
      },
      onError: (msg) => {
        setMicError(msg);
        setIsListening(false);
      },
      onEnd: () => setIsListening(false),
    });
  };

  const handleGrade = (grade: ReviewGrade) => {
    if (!currentCard || !queue) return;
    onGradeCard(currentCard.id, grade);
    const nextCount = reviewedCount + 1;
    setReviewedCount(nextCount);
    // "Errei" devolve o cartão para o fim da fila desta sessão.
    const nextQueue = grade === 'again' ? [...queue, currentCard] : queue;
    resetCardState();
    if (position + 1 >= nextQueue.length) {
      onFinishSession(nextCount);
      setQueue([]);
      setPosition(0);
      return;
    }
    setQueue(nextQueue);
    setPosition(position + 1);
  };

  const otherLanguagesDue = LANGUAGE_LIST.filter((l) => l.code !== language)
    .map((l) => ({lang: l, count: getDueCards(progress.reviewCards, l.code).length}))
    .filter((x) => x.count > 0);

  const avgPronunciation = getAveragePronunciation(progress.pronunciationScores);
  const last14Days = useMemo(() => {
    return Array.from({length: 14}, (_, idx) => {
      const daysAgo = 13 - idx;
      const key = getDaysAgoKey(daysAgo);
      const xp = progress.studyHistory[key] ?? 0;
      const d = new Date();
      d.setDate(d.getDate() - daysAgo);
      const dayLabel = d.toLocaleDateString('pt-BR', {weekday: 'short'}).slice(0, 3);
      return {key, xp, dayLabel, isToday: daysAgo === 0};
    });
  }, [progress.studyHistory]);

  const maxForecast = Math.max(1, ...forecast.map((f) => f.count));
  const intervals = currentCard ? previewIntervals(currentCard) : null;
  const suggested = comparison ? suggestGrade(comparison.accuracy) : null;

  return (
    <section className="space-y-8">
      <div className="space-y-1.5">
        <p className="text-xs font-medium text-[#2563EB]">
          {lang.name} · {progress.reviewsDone} revisões feitas no total
        </p>
        <h2 className="text-2xl md:text-3xl font-semibold tracking-tight text-[#141619]">
          Revisão espaçada
        </h2>
        <p className="text-sm text-[#475569] max-w-2xl leading-relaxed">
          Cada frase que você aprende volta para revisão em intervalos cada vez maiores: 1, 3, 7,
          15, 30, 60 e 120 dias. Errou? Ela volta para o começo. Frases com pronúncia abaixo de 85%
          entram na fila do dia.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Sessão de revisão */}
        <div className="lg:col-span-7 rounded-2xl border border-[#E4E6EA] bg-white p-6 md:p-8 min-h-[340px] flex flex-col">
          {queue === null && (
            <div className="flex flex-1 flex-col justify-between gap-6">
              <div className="space-y-2">
                <p className="text-xs text-[#64748B]">Para revisar hoje em {lang.name}</p>
                <p className="font-mono text-5xl font-semibold tabular-nums text-[#141619]">
                  {dueForLanguage.length}
                </p>
                <p className="text-sm text-[#475569]">
                  {dueForLanguage.length === 0
                    ? languageCards.length === 0
                      ? 'Conclua uma lição ou diálogo: as frases dele entram aqui para revisar a partir de amanhã.'
                      : 'Tudo em dia! Volte amanhã ou aprenda frases novas na trilha.'
                    : `Uma sessão tem até ${SESSION_SIZE} frases e leva poucos minutos. +${XP_PER_REVIEW} XP por frase.`}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                {dueForLanguage.length > 0 ? (
                  <button
                    type="button"
                    onClick={startSession}
                    className="inline-flex items-center gap-2 rounded-xl bg-[#2563EB] px-5 py-3 text-sm font-semibold text-white hover:bg-[#1D4ED8] transition-colors"
                  >
                    <RotateCcw className="h-4 w-4" />
                    Começar revisão
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onJumpToPractice}
                    className="inline-flex items-center gap-2 rounded-xl border border-[#E4E6EA] px-5 py-3 text-sm font-medium text-[#141619] hover:bg-[#FAFAF9]"
                  >
                    Ir para a trilha
                  </button>
                )}
                {otherLanguagesDue.map(({lang: other, count}) => (
                  <button
                    key={other.code}
                    type="button"
                    onClick={() => onSelectLanguage(other.code)}
                    className="text-xs font-medium text-[#2563EB] hover:text-[#1D4ED8]"
                  >
                    {other.name}: {count} para hoje
                  </button>
                ))}
              </div>
            </div>
          )}

          {queue !== null && !currentCard && (
            <div className="flex flex-1 flex-col items-start justify-center gap-4">
              <CheckCircle2 className="h-8 w-8 text-[#059669]" />
              <div className="space-y-1">
                <h3 className="text-xl font-semibold text-[#141619]">Sessão concluída</h3>
                <p className="text-sm text-[#475569]">
                  {reviewedCount} revisões · +{reviewedCount * XP_PER_REVIEW} XP.{' '}
                  {dueForLanguage.length > 0
                    ? `Ainda restam ${dueForLanguage.length} para hoje.`
                    : 'Nada mais vence hoje em ' + lang.name + '.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => (dueForLanguage.length > 0 ? startSession() : setQueue(null))}
                className="rounded-lg bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1D4ED8]"
              >
                {dueForLanguage.length > 0 ? 'Continuar revisando' : 'Voltar'}
              </button>
            </div>
          )}

          {currentCard && intervals && (
            <div className="flex flex-1 flex-col gap-5">
              <div className="flex items-center justify-between text-xs text-[#64748B] font-mono tabular-nums">
                <span>
                  {position + 1} / {queue?.length}
                </span>
                <span>
                  {currentCard.reps === 0 ? 'Nova' : `Caixa ${currentCard.box}`}
                  {currentCard.lapses > 0 ? ` · ${currentCard.lapses} erro(s)` : ''}
                </span>
              </div>

              <div className="space-y-1">
                <p className="text-xs text-[#64748B]">Como se diz em {lang.name.toLowerCase()}?</p>
                <p className="text-xl md:text-2xl font-semibold text-[#141619] leading-snug">
                  {currentCard.meaningPt}
                </p>
              </div>

              {!revealed ? (
                <div className="space-y-3">
                  <p className="text-xs text-[#64748B]">
                    Tente lembrar e dizer em voz alta antes de ver a resposta.
                  </p>
                  <div className="flex flex-wrap items-center gap-3">
                    {speechSupported && (
                      <button
                        type="button"
                        onClick={handleMic}
                        className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition-colors ${
                          isListening
                            ? 'bg-[#DC2626] text-white'
                            : 'bg-[#2563EB] text-white hover:bg-[#1D4ED8]'
                        }`}
                      >
                        {isListening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                        {isListening ? 'Parar' : 'Falar'}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setRevealed(true)}
                      className="inline-flex items-center gap-2 rounded-xl border border-[#E4E6EA] px-4 py-2.5 text-sm font-medium text-[#141619] hover:bg-[#FAFAF9]"
                    >
                      <Eye className="h-4 w-4 text-[#2563EB]" />
                      Mostrar resposta
                    </button>
                  </div>
                  {interim && <p className="text-xs text-[#475569] italic">“{interim}”</p>}
                  {micError && <p className="text-xs text-[#DC2626]">{micError}</p>}
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="rounded-xl bg-[#F7F7F5] p-4 space-y-1">
                    <div className="flex items-start justify-between gap-3">
                      <p className="text-lg font-semibold text-[#141619]">{currentCard.targetText}</p>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => play(currentCard.targetText)}
                          aria-label="Ouvir"
                          className="rounded-lg border border-[#E4E6EA] bg-white p-1.5 hover:bg-[#FAFAF9]"
                        >
                          <Volume2 className="h-4 w-4 text-[#2563EB]" />
                        </button>
                        <button
                          type="button"
                          onClick={() => play(currentCard.targetText, true)}
                          aria-label="Ouvir devagar"
                          className="rounded-lg border border-[#E4E6EA] bg-white p-1.5 hover:bg-[#FAFAF9]"
                        >
                          <Turtle className="h-4 w-4 text-[#2563EB]" />
                        </button>
                      </div>
                    </div>
                    <p className="font-mono text-xs text-[#64748B]">{currentCard.reading}</p>
                    {currentCard.phoneticTip && !comparison && (
                      <p className="text-xs text-[#475569] pt-1">{currentCard.phoneticTip}</p>
                    )}
                  </div>

                  {comparison && (
                    <PronunciationDiffView
                      result={comparison}
                      phoneticTip={currentCard.phoneticTip}
                      onReplayModel={() => play(currentCard.targetText, true)}
                    />
                  )}

                  <div className="space-y-2">
                    <p className="text-xs text-[#64748B]">
                      Como foi?{suggested ? ' (sugestão marcada pela sua pronúncia)' : ''}
                    </p>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {GRADE_BUTTONS.map((btn) => (
                        <button
                          key={btn.grade}
                          type="button"
                          onClick={() => handleGrade(btn.grade)}
                          className={`rounded-xl border bg-white px-3 py-2.5 text-center transition-colors ${btn.className} ${
                            suggested === btn.grade ? 'ring-2 ring-offset-1 ring-[#2563EB]/40' : ''
                          }`}
                        >
                          <span className="block text-sm font-semibold">{btn.label}</span>
                          <span className="block text-[11px] opacity-75">
                            {formatInterval(intervals[btn.grade])}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Painel lateral */}
        <div className="lg:col-span-5 space-y-6">
          <div className="rounded-2xl border border-[#E4E6EA] bg-white p-6 space-y-4">
            <div className="flex items-center gap-2">
              <CalendarDays className="h-4 w-4 text-[#2563EB]" />
              <h3 className="text-base font-semibold text-[#141619]">Próximos 7 dias</h3>
            </div>
            <div className="flex items-end gap-2 h-24">
              {forecast.map((day, i) => {
                const [, m, d] = day.key.split('-');
                return (
                  <div key={day.key} className="flex-1 flex flex-col items-center gap-1 h-full justify-end">
                    <span className="font-mono text-[11px] tabular-nums text-[#475569]">{day.count}</span>
                    <div
                      className={`w-full rounded-md ${i === 0 ? 'bg-[#2563EB]' : 'bg-[#BFDBFE]'}`}
                      style={{height: `${Math.max(4, (day.count / maxForecast) * 64)}px`}}
                    />
                    <span className="text-[10px] text-[#64748B]">{i === 0 ? 'Hoje' : `${d}/${m}`}</span>
                  </div>
                );
              })}
            </div>
            <div className="grid grid-cols-3 gap-2 text-center border-t border-[#E4E6EA] pt-4">
              <div>
                <p className="font-mono text-lg font-semibold tabular-nums text-[#D97706]">{stageCounts.aprendendo}</p>
                <p className="text-[11px] text-[#64748B]">Aprendendo</p>
              </div>
              <div>
                <p className="font-mono text-lg font-semibold tabular-nums text-[#2563EB]">{stageCounts.fixando}</p>
                <p className="text-[11px] text-[#64748B]">Fixando</p>
              </div>
              <div>
                <p className="font-mono text-lg font-semibold tabular-nums text-[#059669]">{stageCounts.dominada}</p>
                <p className="text-[11px] text-[#64748B]">Dominadas</p>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-[#E4E6EA] bg-white p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-semibold text-[#141619]">Consistência (14 dias)</h3>
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#475569] font-mono tabular-nums">
                <Flame className="h-3.5 w-3.5 text-[#D97706]" />
                {progress.streakDays}d · <Shield className="h-3.5 w-3.5 text-[#2563EB]" />
                {progress.streakShields}
              </span>
            </div>
            <div className="grid grid-cols-7 gap-2">
              {last14Days.map((day) => {
                const intensity =
                  day.xp >= progress.dailyGoalXp
                    ? 'bg-[#2563EB] text-white border-[#2563EB]'
                    : day.xp > 0
                      ? 'bg-[#DBEAFE] text-[#1E3A8A] border-[#BFDBFE]'
                      : 'bg-[#F7F7F5] text-[#94A3B8] border-[#E4E6EA]';
                return (
                  <div
                    key={day.key}
                    title={`${day.key}: ${day.xp} XP`}
                    className={`rounded-lg border py-2 text-center ${intensity} ${
                      day.isToday ? 'ring-2 ring-[#2563EB]/30' : ''
                    }`}
                  >
                    <p className="text-[10px] capitalize">{day.dayLabel}</p>
                    <p className="font-mono text-xs font-semibold tabular-nums mt-0.5">{day.xp}</p>
                  </div>
                );
              })}
            </div>
            <p className="text-xs text-[#64748B]">
              Recorde de ofensiva:{' '}
              <strong className="font-mono tabular-nums text-[#141619]">{progress.longestStreak} dias</strong>.
              Escudos protegem a sequência se você perder 1 dia.
            </p>
          </div>

          {hardestCards.length > 0 && (
            <div className="rounded-2xl border border-[#E4E6EA] bg-white p-6 space-y-3">
              <h3 className="text-base font-semibold text-[#141619]">Frases mais difíceis</h3>
              <div className="divide-y divide-[#E4E6EA]">
                {hardestCards.map((card) => (
                  <div key={card.id} className="py-3 first:pt-0 last:pb-0 flex items-start justify-between gap-3">
                    <div className="space-y-0.5">
                      <p className="text-sm font-semibold text-[#141619]">{card.targetText}</p>
                      <p className="text-xs text-[#64748B]">{card.meaningPt}</p>
                      <p className="text-[11px] text-[#94A3B8] font-mono tabular-nums">
                        {card.lapses} erro(s)
                        {card.lastAccuracy !== undefined ? ` · pronúncia ${card.lastAccuracy}%` : ''}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => play(card.targetText, true)}
                      aria-label="Ouvir"
                      className="rounded-lg border border-[#E4E6EA] p-1.5 hover:bg-[#F7F7F5] shrink-0"
                    >
                      <Volume2 className="h-4 w-4 text-[#2563EB]" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="space-y-4">
        <div className="flex items-center gap-2">
          <Gift className="h-4 w-4 text-[#2563EB]" />
          <h3 className="text-lg font-semibold text-[#141619]">Recompensas</h3>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {REWARD_MILESTONES.map((reward) => {
            const unlocked = reward.isUnlocked({
              streakDays: progress.streakDays,
              completedLessons: progress.completedLessonIds.length,
              offlineCount: progress.offlinePackIds.length,
              avgPronunciation,
              bestSprintScore: progress.bestSprintScore,
              dailyXp: progress.dailyXp,
              dailyGoalXp: progress.dailyGoalXp,
              reviewsDone: progress.reviewsDone,
            });
            const claimed = progress.claimedRewardIds.includes(reward.id);
            return (
              <article
                key={reward.id}
                className="rounded-2xl border border-[#E4E6EA] bg-white p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs text-[#64748B]">
                    <span>{reward.requirementLabel}</span>
                    <span className="font-mono font-semibold tabular-nums text-[#2563EB]">
                      +{reward.rewardXp} XP{reward.grantsShield ? ' · +1 Escudo' : ''}
                    </span>
                  </div>
                  <h4 className="text-base font-semibold text-[#141619]">{reward.title}</h4>
                  <p className="text-xs text-[#475569] leading-relaxed">{reward.description}</p>
                </div>
                <div>
                  {claimed ? (
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#059669]">
                      <CheckCircle2 className="h-4 w-4" />
                      Resgatada
                    </span>
                  ) : unlocked ? (
                    <button
                      type="button"
                      onClick={() => onClaimReward(reward.id, reward.rewardXp, Boolean(reward.grantsShield))}
                      className="rounded-lg bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1D4ED8] transition-colors"
                    >
                      Resgatar
                    </button>
                  ) : (
                    <span className="text-xs text-[#94A3B8]">Em andamento</span>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
