import {useCallback, useEffect, useMemo, useState} from 'react';
import {
  Bell,
  BookOpen,
  CheckCircle2,
  Download,
  Flame,
  MessageSquare,
  Mic,
  Play,
  RotateCcw,
  WifiOff,
  X,
  Zap,
} from 'lucide-react';
import {
  LANGUAGE_LIST,
  LANGUAGES,
  LEVEL_LABELS,
  ALL_DIALOGS,
  ALL_LESSONS,
  getDialogsForLanguage,
  getLessonsForLanguage,
  getTrack,
  getTracksForLanguage,
} from './data/curriculum';
import {useOnlineStatus} from './hooks/useOnlineStatus';
import {
  applyXpGain,
  getAveragePronunciation,
  loadProgress,
  recordPronunciationAttempt,
  saveProgress,
  syncOfflinePackToCache,
} from './storage/progress';
import {addCards, cardSeedsFromDialog, cardSeedsFromLesson, getDueCards, gradeCard} from './storage/review';
import type {
  LanguageCode,
  LessonUnit,
  NavTab,
  ProficiencyLevel,
  ReviewGrade,
  TrackId,
  UserProgress,
} from './types/language';
import {AIConversationStudio} from './ui/AIConversationStudio';
import {DialogStudio} from './ui/DialogStudio';
import {LessonPlayer} from './ui/LessonPlayer';
import {OfflineIndicator, PWAInstallButton} from './ui/PWAControls';
import {QuickSprintView} from './ui/QuickSprintView';
import {ReviewView, XP_PER_REVIEW} from './ui/ReviewView';
import {StudySettingsModal} from './ui/StudySettingsModal';

const NAV_ITEMS: {id: NavTab; label: string}[] = [
  {id: 'trilha', label: 'Trilha'},
  {id: 'revisao', label: 'Revisão'},
  {id: 'dialogos', label: 'Diálogos'},
  {id: 'desafio', label: 'Desafio'},
  {id: 'conversa', label: 'Conversa IA'},
];

export default function App() {
  const isOnline = useOnlineStatus();
  const [progress, setProgress] = useState<UserProgress>(() => loadProgress());
  const [activeTab, setActiveTab] = useState<NavTab>('trilha');
  const [activeLesson, setActiveLesson] = useState<LessonUnit | null>(null);
  const [lessonFilter, setLessonFilter] = useState<'all' | 'offline'>('all');
  const [trackFilter, setTrackFilter] = useState<TrackId | 'all'>('all');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [simulateOffline, setSimulateOffline] = useState(false);
  const [imageError, setImageError] = useState<Record<string, boolean>>({});
  const [toast, setToast] = useState<{title: string; body: string} | null>(null);
  const [bannerDismissed, setBannerDismissed] = useState(false);

  const isOfflineEffective = !isOnline || simulateOffline;
  const activeLang = LANGUAGES[progress.selectedLanguage];
  const languageTracks = useMemo(
    () => getTracksForLanguage(progress.selectedLanguage),
    [progress.selectedLanguage]
  );
  // Ordem de estudo: nível (A1 → B1), depois trilha, depois a ordem da lição.
  const languageLessons = useMemo(() => {
    const levelRank: Record<ProficiencyLevel, number> = {iniciante: 0, basico: 1, intermediario: 2};
    const trackRank = new Map(languageTracks.map((t, i) => [t.id, i]));
    return [...getLessonsForLanguage(progress.selectedLanguage)].sort(
      (a, b) =>
        levelRank[a.level] - levelRank[b.level] ||
        (trackRank.get(a.track) ?? 0) - (trackRank.get(b.track) ?? 0) ||
        a.order - b.order
    );
  }, [progress.selectedLanguage, languageTracks]);

  // Persist user progress to localStorage whenever it changes
  useEffect(() => {
    saveProgress(progress);
  }, [progress]);

  // Pre-warm initial default offline packs in Cache Storage once
  useEffect(() => {
    progress.offlinePackIds.forEach((id) => {
      void syncOfflinePackToCache(id, true);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Auto-hide toast notifications after 5s
  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 5000);
    return () => window.clearTimeout(t);
  }, [toast]);

  const showNotification = useCallback((title: string, body: string) => {
    setToast({title, body});
  }, []);

  const handleSelectLanguage = (code: LanguageCode) => {
    setActiveLesson(null);
    setTrackFilter('all');
    setProgress((prev) => ({...prev, selectedLanguage: code}));
  };

  const handleSelectLevel = (level: ProficiencyLevel) => {
    setProgress((prev) => ({...prev, selectedLevel: level}));
  };

  const handleToggleOfflinePack = (packId: string) => {
    setProgress((prev) => {
      const exists = prev.offlinePackIds.includes(packId);
      const nextPacks = exists
        ? prev.offlinePackIds.filter((id) => id !== packId)
        : [...prev.offlinePackIds, packId];
      void syncOfflinePackToCache(packId, !exists);
      showNotification(
        exists ? 'Removido do modo offline' : 'Salvo para acesso offline',
        exists
          ? 'O pacote foi removido do cache local.'
          : 'Disponível para praticar mesmo sem internet.'
      );
      return {...prev, offlinePackIds: nextPacks};
    });
  };

  const handleDownloadAllCurrentLanguage = () => {
    const lessonIds = getLessonsForLanguage(progress.selectedLanguage).map((l) => l.id);
    const dialogIds = getDialogsForLanguage(progress.selectedLanguage).map((d) => d.id);
    const combined = [...lessonIds, ...dialogIds];
    setProgress((prev) => {
      const merged = Array.from(new Set([...prev.offlinePackIds, ...combined]));
      combined.forEach((id) => {
        void syncOfflinePackToCache(id, true);
      });
      return {...prev, offlinePackIds: merged};
    });
    showNotification(
      `Pacote completo de ${activeLang.name} salvo`,
      `${combined.length} lições e diálogos prontos para estudo offline.`
    );
  };

  const handleRecordPronunciation = useCallback(
    (payload: {
      id: string;
      language: LanguageCode;
      targetText: string;
      reading: string;
      meaningPt: string;
      acceptedVariants?: string[];
      phoneticTip?: string;
      accuracy: number;
    }) => {
      setProgress((prev) => recordPronunciationAttempt(prev, payload));
    },
    []
  );

  const handleCompleteLesson = useCallback(
    (lessonId: string, earnedXp: number) => {
      setProgress((prev) => {
        const withXp = applyXpGain(prev, earnedXp);
        const completedLessonIds = prev.completedLessonIds.includes(lessonId)
          ? prev.completedLessonIds
          : [...prev.completedLessonIds, lessonId];
        const lesson = ALL_LESSONS.find((l) => l.id === lessonId);
        const reviewCards = lesson ? addCards(withXp.reviewCards, cardSeedsFromLesson(lesson)) : withXp.reviewCards;
        return {...withXp, completedLessonIds, reviewCards};
      });
    },
    []
  );

  const handleCompleteDialog = useCallback((dialogId: string, xp: number) => {
    setProgress((prev) => {
      const withXp = applyXpGain(prev, xp);
      const completedDialogIds = prev.completedDialogIds.includes(dialogId)
        ? prev.completedDialogIds
        : [...prev.completedDialogIds, dialogId];
      const dialog = ALL_DIALOGS.find((d) => d.id === dialogId);
      const reviewCards = dialog ? addCards(withXp.reviewCards, cardSeedsFromDialog(dialog)) : withXp.reviewCards;
      return {...withXp, completedDialogIds, reviewCards};
    });
  }, []);

  const handleGradeCard = useCallback((cardId: string, grade: ReviewGrade) => {
    setProgress((prev) => {
      const withXp = applyXpGain(prev, XP_PER_REVIEW);
      return {
        ...withXp,
        reviewsDone: prev.reviewsDone + 1,
        reviewCards: prev.reviewCards.map((c) => (c.id === cardId ? gradeCard(c, grade) : c)),
      };
    });
  }, []);

  const handleFinishReviewSession = useCallback(
    (reviewed: number) => {
      showNotification(
        'Revisão concluída',
        `${reviewed} frase(s) revisada(s), +${reviewed * XP_PER_REVIEW} XP. As próximas datas já foram agendadas.`
      );
    },
    [showNotification]
  );

  const handleFinishSprint = useCallback((score: number, xpEarned: number) => {
    setProgress((prev) => {
      const withXp = applyXpGain(prev, xpEarned);
      return {
        ...withXp,
        bestSprintScore: Math.max(prev.bestSprintScore, score),
      };
    });
  }, []);

  const handleEarnChatXp = useCallback((xp: number) => {
    setProgress((prev) => applyXpGain(prev, xp));
  }, []);

  const handleClaimReward = (rewardId: string, xp: number, grantsShield: boolean) => {
    setProgress((prev) => {
      if (prev.claimedRewardIds.includes(rewardId)) return prev;
      const withXp = applyXpGain(prev, xp);
      return {
        ...withXp,
        streakShields: grantsShield ? withXp.streakShields + 1 : withXp.streakShields,
        claimedRewardIds: [...withXp.claimedRewardIds, rewardId],
      };
    });
    showNotification(
      'Recompensa resgatada',
      `+${xp} XP${grantsShield ? ' e +1 Escudo de Ofensiva' : ''} adicionados ao seu perfil.`
    );
  };

  const nextRecommendedLesson = useMemo(() => {
    const inTrack =
      trackFilter === 'all' ? languageLessons : languageLessons.filter((l) => l.track === trackFilter);
    const playable = isOfflineEffective
      ? inTrack.filter((l) => progress.offlinePackIds.includes(l.id))
      : inTrack;
    return (
      playable.find((l) => !progress.completedLessonIds.includes(l.id)) ||
      playable[0] ||
      languageLessons[0]
    );
  }, [languageLessons, trackFilter, progress.completedLessonIds, progress.offlinePackIds, isOfflineEffective]);

  const handleStartRecommended = () => {
    if (!nextRecommendedLesson) return;
    if (isOfflineEffective && !progress.offlinePackIds.includes(nextRecommendedLesson.id)) {
      showNotification(
        'Lição não baixada',
        'Baixe uma lição ou desative o modo offline para praticar.'
      );
      return;
    }
    setActiveTab('trilha');
    setActiveLesson(nextRecommendedLesson);
  };

  const visibleLessons = useMemo(() => {
    let list = languageLessons;
    if (trackFilter !== 'all') list = list.filter((l) => l.track === trackFilter);
    if (lessonFilter === 'offline') list = list.filter((l) => progress.offlinePackIds.includes(l.id));
    return list;
  }, [languageLessons, trackFilter, lessonFilter, progress.offlinePackIds]);

  const trackProgress = useMemo(
    () =>
      languageTracks.map((track) => {
        const lessons = languageLessons.filter((l) => l.track === track.id);
        const done = lessons.filter((l) => progress.completedLessonIds.includes(l.id)).length;
        return {track, total: lessons.length, done};
      }),
    [languageTracks, languageLessons, progress.completedLessonIds]
  );

  const dailyPct = Math.min(100, Math.round((progress.dailyXp / progress.dailyGoalXp) * 100));
  const avgPronunciation = getAveragePronunciation(progress.pronunciationScores);
  const dueToday = getDueCards(progress.reviewCards);
  const dueTodayLang = dueToday.filter((c) => c.language === progress.selectedLanguage);

  const smartReminderHint = useMemo(() => {
    if (bannerDismissed) return null;
    if (dueToday.length > 0) {
      const lang = dueTodayLang.length > 0 ? progress.selectedLanguage : dueToday[0].language;
      const count = dueToday.filter((c) => c.language === lang).length;
      return {
        label: 'Revisão espaçada do dia',
        text: `${count} frase(s) de ${LANGUAGES[lang].name} vencem hoje. Revisar agora é o que fixa o que você já aprendeu.`,
        actionLabel: 'Revisar agora',
        action: () => {
          setProgress((prev) => ({...prev, selectedLanguage: lang}));
          setActiveLesson(null);
          setActiveTab('revisao');
        },
      };
    }
    if (progress.dailyXp < progress.dailyGoalXp) {
      const remaining = progress.dailyGoalXp - progress.dailyXp;
      return {
        label: 'Lembrete de consistência',
        text: `Faltam ${remaining} XP para concluir sua meta diária de ${progress.dailyGoalXp} XP e proteger sua ofensiva.`,
        actionLabel: 'Fazer sprint de 60s',
        action: () => {
          setActiveLesson(null);
          setActiveTab('desafio');
        },
      };
    }
    return null;
  }, [bannerDismissed, dueToday, dueTodayLang.length, progress.selectedLanguage, progress.dailyXp, progress.dailyGoalXp]);

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F7F5] text-[#141619]">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 border-b border-[#E4E6EA] bg-[#F7F7F5]/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-8 px-5 sm:px-8 h-16">
          <button
            type="button"
            onClick={() => {
              setActiveLesson(null);
              setActiveTab('trilha');
            }}
            className="font-display text-lg font-bold tracking-tight text-[#141619] whitespace-nowrap shrink-0"
          >
            Parle &amp; Ori
          </button>

          <nav
            aria-label="Navegação principal"
            className="hidden md:flex items-center gap-7 text-sm font-medium"
          >
            {NAV_ITEMS.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveLesson(null);
                    setActiveTab(item.id);
                  }}
                  className={`relative py-5 transition-colors whitespace-nowrap shrink-0 ${
                    active ? 'text-[#141619]' : 'text-[#64748B] hover:text-[#141619]'
                  }`}
                >
                  {item.label}
                  {item.id === 'revisao' && dueTodayLang.length > 0 && (
                    <span className="ml-1.5 rounded-full bg-[#2563EB] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-white tabular-nums">
                      {dueTodayLang.length}
                    </span>
                  )}
                  {active && (
                    <span className="absolute inset-x-0 bottom-0 h-0.5 bg-[#2563EB]" />
                  )}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={handleStartRecommended}
              className="rounded-lg bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1D4ED8] transition-colors whitespace-nowrap shrink-0"
            >
              Praticar agora
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-5 sm:px-8 py-6 pb-24 md:pb-12 space-y-8">
        {/* Workspace Toolbar (language switcher, level selector, reminders & offline, PWA install) */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E4E6EA] pb-4">
          <div className="flex flex-wrap items-center gap-3">
            <div
              role="group"
              aria-label="Selecionar idioma de estudo"
              className="inline-flex items-center gap-1 rounded-xl bg-[#ECEEEB] p-1"
            >
              {LANGUAGE_LIST.map((lang) => {
                const selected = progress.selectedLanguage === lang.code;
                return (
                  <button
                    key={lang.code}
                    type="button"
                    onClick={() => handleSelectLanguage(lang.code)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      selected
                        ? 'bg-white text-[#141619] shadow-xs'
                        : 'text-[#475569] hover:text-[#141619]'
                    }`}
                  >
                    {lang.name}
                  </button>
                );
              })}
            </div>

            <div className="hidden sm:flex items-center gap-1.5 text-xs text-[#64748B]">
              <span>Nível:</span>
              {(['iniciante', 'basico', 'intermediario'] as ProficiencyLevel[]).map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => handleSelectLevel(lvl)}
                  className={`rounded-md px-2 py-1 font-medium transition-colors whitespace-nowrap ${
                    progress.selectedLevel === lvl
                      ? 'bg-white text-[#141619] border border-[#E4E6EA]'
                      : 'text-[#64748B] hover:text-[#141619]'
                  }`}
                >
                  {LEVEL_LABELS[lvl].code}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E4E6EA] bg-white px-3 py-1.5 text-xs font-medium text-[#334155] hover:border-[#2563EB] hover:text-[#141619] transition-colors whitespace-nowrap shrink-0"
            >
              <Bell className="h-3.5 w-3.5 text-[#2563EB]" />
              Lembretes e Offline
              <span className="font-mono text-[11px] text-[#64748B] tabular-nums">
                ({progress.offlinePackIds.length})
              </span>
            </button>
            <PWAInstallButton />
          </div>
        </div>

        {/* Active Lesson Player overrides main tab view cleanly */}
        {activeLesson ? (
          <LessonPlayer
            lesson={activeLesson}
            onExit={() => setActiveLesson(null)}
            onRecordPronunciation={handleRecordPronunciation}
            onCompleteLesson={(id, xp) => handleCompleteLesson(id, xp)}
          />
        ) : (
          <>
            {activeTab === 'trilha' && (
              <div className="space-y-8">
                {/* 2-Column Editorial Hero Stage */}
                <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
                  <div className="lg:col-span-7 rounded-2xl border border-[#E4E6EA] bg-white p-7 md:p-9 flex flex-col justify-between gap-6">
                    <div className="space-y-3">
                      <p className="text-xs font-medium text-[#64748B]">
                        {activeLang.name} ({activeLang.nativeName}) · {LEVEL_LABELS[progress.selectedLevel].label} ({LEVEL_LABELS[progress.selectedLevel].code})
                      </p>
                      <h1 className="text-3xl md:text-4xl font-semibold tracking-tight text-[#141619] leading-[1.15]">
                        Fale {activeLang.name.toLowerCase()} em voz alta com correção real desde o primeiro minuto
                      </h1>
                      <p className="text-sm md:text-base text-[#475569] leading-relaxed max-w-xl">
                        {activeLang.scriptNote}. Exercícios interativos de pronúncia, diálogos guiados, desafios de 60 segundos e conversa em tempo real com {activeLang.tutorName}.
                      </p>
                    </div>

                    <div className="space-y-4">
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs text-[#475569]">
                          <span>Meta diária de estudo</span>
                          <span className="font-mono font-semibold tabular-nums text-[#141619]">
                            {progress.dailyXp} / {progress.dailyGoalXp} XP ({dailyPct}%)
                          </span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-[#ECEEEB]">
                          <div
                            className="h-full rounded-full bg-[#2563EB] transition-all duration-300"
                            style={{width: `${dailyPct}%`}}
                          />
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-3 pt-1">
                        <button
                          type="button"
                          onClick={handleStartRecommended}
                          className="inline-flex items-center gap-2 rounded-xl bg-[#2563EB] px-5 py-3 text-sm font-semibold text-white hover:bg-[#1D4ED8] transition-colors whitespace-nowrap"
                        >
                          <Mic className="h-4 w-4" />
                          {nextRecommendedLesson
                            ? `Iniciar: ${nextRecommendedLesson.title}`
                            : 'Começar lição'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setActiveTab('conversa')}
                          className="inline-flex items-center gap-2 rounded-xl border border-[#E4E6EA] bg-white px-5 py-3 text-sm font-medium text-[#141619] hover:bg-[#FAFAF9] transition-colors whitespace-nowrap"
                        >
                          <MessageSquare className="h-4 w-4 text-[#2563EB]" />
                          Conversar com {activeLang.tutorName}
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="lg:col-span-5 relative overflow-hidden rounded-2xl border border-[#E4E6EA] bg-[#1E293B] min-h-[260px] lg:min-h-full">
                    {!imageError[activeLang.code] ? (
                      <img
                        src={activeLang.image}
                        alt={`Estudo cultural em ${activeLang.city} para aprender ${activeLang.name}`}
                        referrerPolicy="no-referrer"
                        onError={() =>
                          setImageError((prev) => ({...prev, [activeLang.code]: true}))
                        }
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="h-full w-full bg-gradient-to-br from-[#1E3A8A] to-[#0F172A] flex items-center justify-center p-8 text-white">
                        <span className="font-display text-5xl font-bold opacity-80">
                          {activeLang.nativeName}
                        </span>
                      </div>
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent" />
                    <div className="absolute inset-x-0 bottom-0 p-6 text-white space-y-1">
                      <p className="text-xs font-medium text-white/80">
                        {activeLang.city} · Tutor IA: {activeLang.tutorName}
                      </p>
                      <p className="font-display text-2xl font-semibold">
                        {activeLang.nativeName}
                      </p>
                      <p className="text-xs text-white/85 leading-relaxed">
                        “{activeLang.tutorGreeting}”
                      </p>
                    </div>
                  </div>
                </section>

                {/* Full-width 4-Column Metric Strip */}
                <section
                  aria-label="Resumo do progresso"
                  className="grid grid-cols-2 lg:grid-cols-4 gap-4"
                >
                  <div className="rounded-xl border border-[#E4E6EA] bg-white p-5 space-y-1">
                    <p className="text-xs text-[#64748B]">Ofensiva atual</p>
                    <p className="font-mono text-2xl font-semibold tabular-nums text-[#141619]">
                      {progress.streakDays} {progress.streakDays === 1 ? 'dia' : 'dias'}
                    </p>
                    <p className="text-xs text-[#64748B]">
                      {progress.streakShields} escudo(s) disponível(is)
                    </p>
                  </div>

                  <div className="rounded-xl border border-[#E4E6EA] bg-white p-5 space-y-1">
                    <p className="text-xs text-[#64748B]">XP acumulado</p>
                    <p className="font-mono text-2xl font-semibold tabular-nums text-[#2563EB]">
                      {progress.totalXp} XP
                    </p>
                    <p className="text-xs text-[#64748B]">
                      +{progress.dailyXp} XP hoje
                    </p>
                  </div>

                  <div className="rounded-xl border border-[#E4E6EA] bg-white p-5 space-y-1">
                    <p className="text-xs text-[#64748B]">Precisão vocal média</p>
                    <p className="font-mono text-2xl font-semibold tabular-nums text-[#141619]">
                      {avgPronunciation > 0 ? `${avgPronunciation}%` : '—'}
                    </p>
                    <p className="text-xs text-[#64748B]">
                      {progress.pronunciationScores.length} frase(s) avaliada(s)
                    </p>
                  </div>

                  <div className="rounded-xl border border-[#E4E6EA] bg-white p-5 space-y-1">
                    <p className="text-xs text-[#64748B]">Acesso offline</p>
                    <p className="font-mono text-2xl font-semibold tabular-nums text-[#141619]">
                      {progress.offlinePackIds.length} pacotes
                    </p>
                    <button
                      type="button"
                      onClick={() => setSettingsOpen(true)}
                      className="text-xs font-medium text-[#2563EB] hover:text-[#1D4ED8]"
                    >
                      Gerenciar downloads
                    </button>
                  </div>
                </section>

                {/* Contextual Smart Reminder Strip */}
                {smartReminderHint && (
                  <div className="rounded-xl border border-[#E4E6EA] bg-white px-5 py-4 flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-start gap-3">
                      <Flame className="h-4 w-4 text-[#D97706] shrink-0 mt-0.5" />
                      <div className="space-y-0.5">
                        <p className="text-xs font-semibold text-[#141619]">
                          {smartReminderHint.label}
                        </p>
                        <p className="text-xs text-[#475569]">{smartReminderHint.text}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={smartReminderHint.action}
                        className="text-xs font-semibold text-[#2563EB] hover:text-[#1D4ED8] whitespace-nowrap"
                      >
                        {smartReminderHint.actionLabel}
                      </button>
                      <button
                        type="button"
                        onClick={() => setBannerDismissed(true)}
                        className="text-[#94A3B8] hover:text-[#141619]"
                        aria-label="Dispensar lembrete"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                )}

                {/* Curriculum Path Section */}
                <section className="space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div className="space-y-1">
                      <h2 className="text-xl md:text-2xl font-semibold text-[#141619]">
                        Trilhas de {activeLang.name}
                      </h2>
                      <p className="text-xs text-[#64748B]">
                        {trackFilter === 'all'
                          ? 'Escolha uma trilha temática ou siga todas na ordem sugerida (A1 → B1).'
                          : getTrack(trackFilter).description}
                      </p>
                    </div>

                    <div className="inline-flex items-center gap-1 rounded-lg bg-[#ECEEEB] p-1">
                      <button
                        type="button"
                        onClick={() => setLessonFilter('all')}
                        className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                          lessonFilter === 'all'
                            ? 'bg-white text-[#141619] shadow-xs'
                            : 'text-[#64748B] hover:text-[#141619]'
                        }`}
                      >
                        Todas
                      </button>
                      <button
                        type="button"
                        onClick={() => setLessonFilter('offline')}
                        className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                          lessonFilter === 'offline'
                            ? 'bg-white text-[#141619] shadow-xs'
                            : 'text-[#64748B] hover:text-[#141619]'
                        }`}
                      >
                        Salvas offline
                      </button>
                    </div>
                  </div>

                  <div
                    role="group"
                    aria-label="Escolher trilha"
                    className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2"
                  >
                    {[
                      {
                        id: 'all' as const,
                        title: 'Todas',
                        done: trackProgress.reduce((n, t) => n + t.done, 0),
                        total: languageLessons.length,
                      },
                      ...trackProgress.map((t) => ({id: t.track.id, title: t.track.title, done: t.done, total: t.total})),
                    ].map((item) => {
                      const selected = trackFilter === item.id;
                      const pct = item.total ? Math.round((item.done / item.total) * 100) : 0;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setTrackFilter(item.id)}
                          className={`rounded-xl border px-3 py-2.5 text-left transition-colors ${
                            selected
                              ? 'border-[#2563EB] bg-[#EFF6FF]'
                              : 'border-[#E4E6EA] bg-white hover:border-[#2563EB]/50'
                          }`}
                        >
                          <span className="block text-xs font-semibold text-[#141619] truncate">{item.title}</span>
                          <span className="block font-mono text-[11px] tabular-nums text-[#64748B]">
                            {item.done}/{item.total} lições
                          </span>
                          <span className="mt-1.5 block h-1 w-full overflow-hidden rounded-full bg-[#ECEEEB]">
                            <span className="block h-full rounded-full bg-[#2563EB]" style={{width: `${pct}%`}} />
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {visibleLessons.length === 0 ? (
                    <div className="rounded-2xl border border-[#E4E6EA] bg-white p-8 text-center space-y-3">
                      <p className="text-sm font-medium text-[#141619]">
                        Nenhuma lição {trackFilter === 'all' ? '' : `da trilha ${getTrack(trackFilter).title} `}de {activeLang.name} salva offline ainda.
                      </p>
                      <button
                        type="button"
                        onClick={handleDownloadAllCurrentLanguage}
                        className="rounded-lg bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1D4ED8]"
                      >
                        Baixar trilha de {activeLang.name} agora
                      </button>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {visibleLessons.map((lesson) => {
                        const completed = progress.completedLessonIds.includes(lesson.id);
                        const savedOffline = progress.offlinePackIds.includes(lesson.id);
                        const blocked = isOfflineEffective && !savedOffline;

                        return (
                          <article
                            key={lesson.id}
                            className="rounded-2xl border border-[#E4E6EA] bg-white p-6 flex flex-col justify-between gap-5"
                          >
                            <div className="space-y-2">
                              <div className="flex items-center justify-between gap-2 text-xs text-[#64748B]">
                                <span className="font-mono tabular-nums">
                                  {getTrack(lesson.track).title} · {LEVEL_LABELS[lesson.level].code} · {lesson.durationMin} min · +{lesson.xpReward} XP
                                </span>
                                {completed && (
                                  <span className="inline-flex items-center gap-1 font-medium text-[#059669]">
                                    <CheckCircle2 className="h-3.5 w-3.5" />
                                    Concluída
                                  </span>
                                )}
                              </div>

                              <h3 className="text-lg font-semibold text-[#141619]">
                                {lesson.title}
                              </h3>
                              <p className="text-sm text-[#475569] leading-relaxed">
                                {lesson.scenario}
                              </p>
                              <p className="text-xs text-[#64748B] font-mono tabular-nums">
                                {lesson.exercises.length} exercícios · {lesson.sizeKb} KB offline
                              </p>
                            </div>

                            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E4E6EA] pt-4">
                              <button
                                type="button"
                                disabled={blocked}
                                onClick={() => setActiveLesson(lesson)}
                                className="inline-flex items-center gap-2 rounded-lg bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-45 transition-colors whitespace-nowrap"
                              >
                                {blocked ? (
                                  <>
                                    <WifiOff className="h-3.5 w-3.5" />
                                    Requer download
                                  </>
                                ) : (
                                  <>
                                    <Play className="h-3.5 w-3.5" />
                                    {completed ? 'Revisar lição' : 'Iniciar lição'}
                                  </>
                                )}
                              </button>

                              <button
                                type="button"
                                onClick={() => handleToggleOfflinePack(lesson.id)}
                                className={`inline-flex items-center gap-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                                  savedOffline
                                    ? 'text-[#059669] hover:text-[#047857]'
                                    : 'text-[#475569] hover:text-[#141619]'
                                }`}
                              >
                                <Download className="h-3.5 w-3.5" />
                                {savedOffline ? 'Salvo offline' : 'Baixar offline'}
                              </button>
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  )}
                </section>
              </div>
            )}

            {activeTab === 'dialogos' && (
              <DialogStudio
                language={progress.selectedLanguage}
                completedDialogIds={progress.completedDialogIds}
                offlinePackIds={progress.offlinePackIds}
                isOfflineEffective={isOfflineEffective}
                onToggleOfflinePack={handleToggleOfflinePack}
                onRecordPronunciation={handleRecordPronunciation}
                onCompleteDialog={handleCompleteDialog}
              />
            )}

            {activeTab === 'desafio' && (
              <QuickSprintView
                language={progress.selectedLanguage}
                bestSprintScore={progress.bestSprintScore}
                onFinishSprint={handleFinishSprint}
              />
            )}

            {activeTab === 'conversa' && (
              <AIConversationStudio
                language={progress.selectedLanguage}
                level={progress.selectedLevel}
                isOfflineEffective={isOfflineEffective}
                onChangeLevel={handleSelectLevel}
                onEarnChatXp={handleEarnChatXp}
                onGoToOfflineLessons={() => {
                  setLessonFilter('offline');
                  setActiveTab('trilha');
                }}
              />
            )}

            {activeTab === 'revisao' && (
              <ReviewView
                progress={progress}
                onGradeCard={handleGradeCard}
                onFinishSession={handleFinishReviewSession}
                onSelectLanguage={handleSelectLanguage}
                onClaimReward={handleClaimReward}
                onJumpToPractice={() => setActiveTab('trilha')}
              />
            )}
          </>
        )}
      </main>

      {/* Quiet Footer */}
      <footer className="hidden md:block border-t border-[#E4E6EA] bg-[#F7F7F5] py-5">
        <div className="mx-auto max-w-6xl px-8 flex flex-wrap items-center justify-between gap-4 text-xs text-[#64748B]">
          <span>Parle &amp; Ori — Estudo pessoal por voz em Francês, Japonês, Coreano e Mandarim.</span>
          <span>Progresso salvo localmente no navegador · Pacotes selecionados prontos para uso offline.</span>
        </div>
      </footer>

      {/* Mobile Compact Bottom Tab Bar (<= 15% mobile height cap) */}
      <nav
        aria-label="Navegação móvel"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 border-t border-[#E4E6EA] bg-white/95 backdrop-blur-sm"
      >
        <div className="grid grid-cols-5 h-14">
          {[
            {id: 'trilha' as NavTab, label: 'Trilha', icon: BookOpen},
            {id: 'revisao' as NavTab, label: 'Revisão', icon: RotateCcw},
            {id: 'dialogos' as NavTab, label: 'Diálogos', icon: Mic},
            {id: 'desafio' as NavTab, label: 'Desafio', icon: Zap},
            {id: 'conversa' as NavTab, label: 'IA', icon: MessageSquare},
          ].map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveLesson(null);
                  setActiveTab(item.id);
                }}
                className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
                  active ? 'text-[#2563EB]' : 'text-[#64748B]'
                }`}
              >
                <span className="relative">
                  <Icon className="h-4 w-4" />
                  {item.id === 'revisao' && dueTodayLang.length > 0 && (
                    <span className="absolute -top-1.5 -right-2.5 rounded-full bg-[#2563EB] px-1 font-mono text-[9px] font-semibold leading-tight text-white tabular-nums">
                      {dueTodayLang.length}
                    </span>
                  )}
                </span>
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Smart Notification Toast */}
      {toast && (
        <div
          role="status"
          className="fixed top-20 right-4 z-50 w-80 rounded-xl border border-[#E4E6EA] bg-white p-4 shadow-lg space-y-1"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2">
              <Bell className="h-4 w-4 text-[#2563EB] shrink-0" />
              <p className="text-xs font-semibold text-[#141619]">{toast.title}</p>
            </div>
            <button
              type="button"
              onClick={() => setToast(null)}
              className="text-[#94A3B8] hover:text-[#141619]"
              aria-label="Fechar notificação"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <p className="text-xs text-[#475569] leading-relaxed pl-6">{toast.body}</p>
        </div>
      )}

      <OfflineIndicator
        isOnline={isOnline}
        isSimulated={simulateOffline}
        onExitSimulation={() => setSimulateOffline(false)}
      />

      <StudySettingsModal
        open={settingsOpen}
        progress={progress}
        simulateOffline={simulateOffline}
        onClose={() => setSettingsOpen(false)}
        onUpdateReminders={(reminders) => setProgress((prev) => ({...prev, reminders}))}
        onUpdateDailyGoal={(dailyGoalXp) => setProgress((prev) => ({...prev, dailyGoalXp}))}
        onToggleOfflinePack={handleToggleOfflinePack}
        onDownloadAllCurrentLanguage={handleDownloadAllCurrentLanguage}
        onToggleSimulateOffline={() => setSimulateOffline((v) => !v)}
        onTriggerSmartNotification={showNotification}
      />
    </div>
  );
}
