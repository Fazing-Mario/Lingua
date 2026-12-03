import {useEffect, useMemo, useRef, useState} from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Mic,
  MicOff,
  RotateCcw,
  Turtle,
  Volume2,
  XCircle,
} from 'lucide-react';
import {comparePronunciation, normalizeText} from '../correction/compare';
import {LANGUAGES, LEVEL_LABELS} from '../data/curriculum';
import {VoiceRecognizer, isSpeechRecognitionSupported} from '../speech/recognition';
import {speakPhrase, stopSpeaking} from '../speech/synthesis';
import {cardSeedsFromExercise} from '../storage/review';
import type {LessonUnit, PronunciationComparison} from '../types/language';
import {PronunciationDiffView} from './PronunciationDiffView';

interface LessonPlayerProps {
  lesson: LessonUnit;
  onExit: () => void;
  onRecordPronunciation: (payload: {
    id: string;
    language: LessonUnit['language'];
    targetText: string;
    reading: string;
    meaningPt: string;
    acceptedVariants?: string[];
    phoneticTip?: string;
    accuracy: number;
  }) => void;
  onCompleteLesson: (lessonId: string, earnedXp: number, avgAccuracy: number) => void;
}

export function LessonPlayer({
  lesson,
  onExit,
  onRecordPronunciation,
  onCompleteLesson,
}: LessonPlayerProps) {
  const lang = LANGUAGES[lesson.language];
  const recognizerRef = useRef<VoiceRecognizer | null>(null);

  const [stepIndex, setStepIndex] = useState(0);
  const [isListening, setIsListening] = useState(false);
  const [interimText, setInterimText] = useState('');
  const [manualInput, setManualInput] = useState('');
  const [micError, setMicError] = useState<string | null>(null);
  const [isSpeakingAudio, setIsSpeakingAudio] = useState(false);

  const [comparison, setComparison] = useState<PronunciationComparison | null>(null);
  const [selectedTokens, setSelectedTokens] = useState<number[]>([]);
  const [buildChecked, setBuildChecked] = useState<boolean | null>(null);
  const [selectedChoiceIdx, setSelectedChoiceIdx] = useState<number | null>(null);
  const [stepCompleted, setStepCompleted] = useState(false);

  const [sessionScores, setSessionScores] = useState<number[]>([]);
  const [finished, setFinished] = useState(false);

  const currentExercise = lesson.exercises[stepIndex];
  const speechSupported = useMemo(() => isSpeechRecognitionSupported(), []);

  // Deterministic shuffled token list per build exercise
  const shuffledTokenIndices = useMemo(() => {
    if (!currentExercise?.tokens) return [];
    const indices = currentExercise.tokens.map((_, i) => i);
    for (let i = indices.length - 1; i > 0; i--) {
      const j = (i * 7 + stepIndex * 3) % (i + 1);
      [indices[i], indices[j]] = [indices[j], indices[i]];
    }
    return indices;
  }, [currentExercise, stepIndex]);

  useEffect(() => {
    recognizerRef.current = new VoiceRecognizer();
    return () => {
      recognizerRef.current?.stop();
      stopSpeaking();
    };
  }, []);

  useEffect(() => {
    setComparison(null);
    setInterimText('');
    setManualInput('');
    setMicError(null);
    setSelectedTokens([]);
    setBuildChecked(null);
    setSelectedChoiceIdx(null);
    setStepCompleted(false);
    recognizerRef.current?.stop();
    setIsListening(false);
    stopSpeaking();
  }, [stepIndex, lesson.id]);

  const handlePlayAudio = (slow = false) => {
    if (!currentExercise) return;
    speakPhrase(currentExercise.targetText, lang.bcp47, {
      rate: slow ? 0.7 : 0.96,
      onStart: () => setIsSpeakingAudio(true),
      onEnd: () => setIsSpeakingAudio(false),
    });
  };

  const evaluateSpeech = (spoken: string) => {
    if (!currentExercise) return;
    const result = comparePronunciation(
      spoken,
      currentExercise.targetText,
      lesson.language,
      currentExercise.acceptedVariants
    );
    setComparison(result);
    setSessionScores((prev) => [...prev, result.accuracy]);
    onRecordPronunciation({
      id: currentExercise.id,
      language: lesson.language,
      targetText: currentExercise.targetText,
      reading: currentExercise.reading,
      meaningPt: cardSeedsFromExercise(currentExercise, lesson.language)[0]?.meaningPt ?? currentExercise.promptPt,
      acceptedVariants: currentExercise.acceptedVariants,
      phoneticTip: currentExercise.phoneticTip,
      accuracy: result.accuracy,
    });
    if (result.passed) {
      setStepCompleted(true);
    }
  };

  const handleToggleMic = () => {
    if (!recognizerRef.current) return;
    if (isListening) {
      recognizerRef.current.stop();
      setIsListening(false);
      return;
    }

    stopSpeaking();
    setMicError(null);
    setInterimText('');

    recognizerRef.current.start(lang.bcp47, {
      onStart: () => setIsListening(true),
      onInterim: (text) => setInterimText(text),
      onResult: (finalTranscript) => {
        setInterimText('');
        setManualInput(finalTranscript);
        evaluateSpeech(finalTranscript);
      },
      onError: (msg) => {
        setMicError(msg);
        setIsListening(false);
      },
      onEnd: () => setIsListening(false),
    });
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualInput.trim()) return;
    evaluateSpeech(manualInput.trim());
  };

  const handleToggleToken = (idx: number) => {
    if (buildChecked === true) return;
    setBuildChecked(null);
    setSelectedTokens((prev) =>
      prev.includes(idx) ? prev.filter((item) => item !== idx) : [...prev, idx]
    );
  };

  const handleCheckBuild = () => {
    if (!currentExercise?.tokens) return;
    const joiner = lesson.language === 'fr' || lesson.language === 'ko' ? ' ' : '';
    const assembled = selectedTokens.map((i) => currentExercise.tokens![i]).join(joiner);
    // Montagem exige a ordem exata (ignorando pontuação e espaços).
    const squash = (t: string) => normalizeText(t).replace(/\s+/g, '');
    const passed = [currentExercise.targetText, ...(currentExercise.acceptedVariants ?? [])].some(
      (candidate) => squash(candidate) === squash(assembled)
    );
    setBuildChecked(passed);
    if (passed) {
      setStepCompleted(true);
      setSessionScores((prev) => [...prev, 100]);
      handlePlayAudio(false);
    }
  };

  const handleSelectChoice = (idx: number) => {
    if (!currentExercise?.choices) return;
    setSelectedChoiceIdx(idx);
    const choice = currentExercise.choices[idx];
    if (choice.isCorrect) {
      setStepCompleted(true);
      setSessionScores((prev) => [...prev, 100]);
    }
  };

  const handleNext = () => {
    if (stepIndex < lesson.exercises.length - 1) {
      setStepIndex((prev) => prev + 1);
    } else {
      const avg =
        sessionScores.length > 0
          ? Math.round(sessionScores.reduce((a, b) => a + b, 0) / sessionScores.length)
          : 90;
      setFinished(true);
      onCompleteLesson(lesson.id, lesson.xpReward, avg);
    }
  };

  if (finished) {
    const avg =
      sessionScores.length > 0
        ? Math.round(sessionScores.reduce((a, b) => a + b, 0) / sessionScores.length)
        : 90;
    return (
      <section className="mx-auto max-w-2xl rounded-2xl border border-[#E4E6EA] bg-white p-8 md:p-10 space-y-6">
        <div className="space-y-2">
          <p className="text-xs font-medium text-[#059669]">
            Lição concluída · {lang.name} · {LEVEL_LABELS[lesson.level].code}
          </p>
          <h2 className="text-2xl md:text-3xl font-semibold tracking-tight text-[#141619]">
            {lesson.title}
          </h2>
          <p className="text-sm text-[#475569] leading-relaxed">
            Excelente consistência. Seu progresso e sua ofensiva foram atualizados, e as frases desta lição entraram na sua revisão espaçada.
          </p>
        </div>

        <div className="grid grid-cols-3 gap-4 border-y border-[#E4E6EA] py-5">
          <div>
            <p className="text-xs text-[#64748B]">XP ganho</p>
            <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#2563EB]">
              +{lesson.xpReward}
            </p>
          </div>
          <div>
            <p className="text-xs text-[#64748B]">Precisão média</p>
            <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#141619]">
              {avg}%
            </p>
          </div>
          <div>
            <p className="text-xs text-[#64748B]">Exercícios</p>
            <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#141619]">
              {lesson.exercises.length}/{lesson.exercises.length}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onExit}
            className="rounded-lg bg-[#2563EB] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#1D4ED8] transition-colors whitespace-nowrap"
          >
            Voltar à trilha
          </button>
          <button
            type="button"
            onClick={() => {
              setStepIndex(0);
              setSessionScores([]);
              setFinished(false);
            }}
            className="inline-flex items-center gap-2 rounded-lg border border-[#E4E6EA] bg-white px-4 py-2.5 text-sm font-medium text-[#334155] hover:bg-[#F7F7F5] transition-colors whitespace-nowrap"
          >
            <RotateCcw className="h-4 w-4" />
            Praticar novamente
          </button>
        </div>
      </section>
    );
  }

  const progressPct = Math.round(((stepIndex + (stepCompleted ? 1 : 0)) / lesson.exercises.length) * 100);
  const exerciseTypeLabel =
    currentExercise.kind === 'speak'
      ? 'Pronúncia por voz'
      : currentExercise.kind === 'build'
        ? 'Montagem de frase'
        : 'Compreensão auditiva';

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E4E6EA] pb-4">
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={onExit}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[#475569] hover:text-[#141619] transition-colors whitespace-nowrap"
          >
            <ArrowLeft className="h-4 w-4" />
            Sair da lição
          </button>
          <span className="text-slate-300" aria-hidden="true">
            |
          </span>
          <div className="text-sm text-[#475569]">
            <span className="font-semibold text-[#141619]">{lesson.title}</span>
            <span className="mx-2 text-slate-300" aria-hidden="true">
              ·
            </span>
            <span className="font-mono text-xs tabular-nums">
              Etapa {stepIndex + 1} de {lesson.exercises.length}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-3 w-full sm:w-56">
          <div className="h-2 flex-1 overflow-hidden rounded-full bg-[#E4E6EA]">
            <div
              className="h-full rounded-full bg-[#2563EB] transition-all duration-200"
              style={{width: `${progressPct}%`}}
            />
          </div>
          <span className="font-mono text-xs font-medium tabular-nums text-[#475569]">
            {progressPct}%
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 rounded-2xl border border-[#E4E6EA] bg-white p-6 md:p-8 space-y-6">
          <div className="space-y-2">
            <p className="text-xs font-medium text-[#2563EB]">
              {exerciseTypeLabel} · {lang.name} ({LEVEL_LABELS[lesson.level].code})
            </p>
            <h2 className="text-xl md:text-2xl font-semibold text-[#141619]">
              {currentExercise.promptPt}
            </h2>
          </div>

          {currentExercise.kind === 'speak' && (
            <div className="space-y-5">
              <div className="rounded-xl border border-[#E4E6EA] bg-[#FAFAF9] p-5 space-y-3">
                <p className="text-2xl md:text-3xl font-semibold tracking-tight text-[#141619]">
                  {currentExercise.targetText}
                </p>
                <p className="font-mono text-sm text-[#475569]">{currentExercise.reading}</p>
                <div className="flex flex-wrap items-center gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => handlePlayAudio(false)}
                    className="inline-flex items-center gap-2 rounded-lg border border-[#E4E6EA] bg-white px-4 py-2 text-sm font-medium text-[#141619] hover:bg-[#F7F7F5] transition-colors whitespace-nowrap"
                  >
                    <Volume2 className="h-4 w-4 text-[#2563EB]" />
                    {isSpeakingAudio ? 'Reproduzindo...' : 'Ouvir modelo'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handlePlayAudio(true)}
                    className="inline-flex items-center gap-2 rounded-lg border border-[#E4E6EA] bg-white px-4 py-2 text-sm font-medium text-[#475569] hover:text-[#141619] hover:bg-[#F7F7F5] transition-colors whitespace-nowrap"
                  >
                    <Turtle className="h-4 w-4" />
                    Ouvir lento (0,7x)
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={handleToggleMic}
                  className={`inline-flex items-center gap-2.5 rounded-xl px-6 py-3 text-sm font-semibold transition-colors whitespace-nowrap ${
                    isListening
                      ? 'bg-[#DC2626] text-white hover:bg-[#B91C1C]'
                      : 'bg-[#2563EB] text-white hover:bg-[#1D4ED8]'
                  }`}
                >
                  {isListening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                  {isListening ? 'Parar gravação' : 'Falar agora'}
                </button>
                {!speechSupported && (
                  <span className="text-xs text-[#64748B]">
                    Reconhecimento de voz disponível no Chrome/Edge; use o campo abaixo neste navegador.
                  </span>
                )}
              </div>

              {isListening && (
                <p className="text-sm text-[#2563EB] font-medium">
                  Ouvindo em {lang.name}... {interimText ? `“${interimText}”` : 'Pode falar claramente.'}
                </p>
              )}

              {micError && (
                <p className="rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-4 py-2.5 text-xs text-[#991B1B]">
                  {micError}
                </p>
              )}

              <form onSubmit={handleManualSubmit} className="flex flex-col sm:flex-row gap-2.5 pt-1">
                <input
                  type="text"
                  value={manualInput}
                  onChange={(e) => setManualInput(e.target.value)}
                  placeholder={`Ou digite em ${lang.name} / leitura fonética para conferir...`}
                  className="flex-1 rounded-lg border border-[#E4E6EA] bg-white px-3.5 py-2.5 text-sm text-[#141619] placeholder:text-[#94A3B8] focus:border-[#2563EB]"
                />
                <button
                  type="submit"
                  className="rounded-lg border border-[#E4E6EA] bg-[#FAFAF9] px-4 py-2.5 text-sm font-medium text-[#141619] hover:bg-[#F1F5F9] transition-colors whitespace-nowrap"
                >
                  Verificar texto
                </button>
              </form>

              {comparison && (
                <PronunciationDiffView
                  result={comparison}
                  phoneticTip={currentExercise.phoneticTip}
                  onReplayModel={() => handlePlayAudio(true)}
                />
              )}
            </div>
          )}

          {currentExercise.kind === 'build' && currentExercise.tokens && (
            <div className="space-y-5">
              <div className="min-h-[76px] rounded-xl border border-dashed border-[#CBD5E1] bg-[#FAFAF9] p-4 flex flex-wrap items-center gap-2">
                {selectedTokens.length === 0 ? (
                  <span className="text-sm text-[#94A3B8]">
                    Selecione os blocos abaixo na ordem correta para construir a frase.
                  </span>
                ) : (
                  selectedTokens.map((tokenIdx) => (
                    <button
                      key={`sel-${tokenIdx}`}
                      type="button"
                      onClick={() => handleToggleToken(tokenIdx)}
                      className="rounded-lg border border-[#2563EB]/30 bg-white px-3.5 py-2 text-base font-medium text-[#141619] hover:border-[#DC2626]/50 transition-colors"
                    >
                      {currentExercise.tokens![tokenIdx]}
                    </button>
                  ))
                )}
              </div>

              <div className="flex flex-wrap gap-2">
                {shuffledTokenIndices.map((tokenIdx) => {
                  const isUsed = selectedTokens.includes(tokenIdx);
                  return (
                    <button
                      key={`pool-${tokenIdx}`}
                      type="button"
                      disabled={isUsed}
                      onClick={() => handleToggleToken(tokenIdx)}
                      className={`rounded-lg border px-4 py-2.5 text-sm font-medium transition-colors ${
                        isUsed
                          ? 'border-[#E4E6EA] bg-[#F7F7F5] text-transparent select-none cursor-default'
                          : 'border-[#E4E6EA] bg-white text-[#141619] hover:border-[#2563EB] hover:bg-[#EFF6FF]'
                      }`}
                    >
                      {currentExercise.tokens![tokenIdx]}
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={handleCheckBuild}
                  disabled={selectedTokens.length === 0}
                  className="rounded-lg bg-[#2563EB] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#1D4ED8] disabled:opacity-40 transition-colors whitespace-nowrap"
                >
                  Verificar ordem
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedTokens([]);
                    setBuildChecked(null);
                  }}
                  className="rounded-lg border border-[#E4E6EA] px-4 py-2.5 text-sm font-medium text-[#475569] hover:bg-[#F7F7F5] transition-colors whitespace-nowrap"
                >
                  Limpar
                </button>
              </div>

              {buildChecked !== null && (
                <div
                  className={`rounded-xl border p-4 space-y-2 ${
                    buildChecked
                      ? 'border-[#A7F3D0] bg-[#ECFDF5]'
                      : 'border-[#FECACA] bg-[#FEF2F2]'
                  }`}
                >
                  <div className="flex items-center gap-2 text-sm font-semibold">
                    {buildChecked ? (
                      <>
                        <CheckCircle2 className="h-4 w-4 text-[#059669]" />
                        <span className="text-[#065F46]">Frase correta!</span>
                      </>
                    ) : (
                      <>
                        <XCircle className="h-4 w-4 text-[#DC2626]" />
                        <span className="text-[#991B1B]">
                          Quase lá — tente ajustar a ordem das palavras.
                        </span>
                      </>
                    )}
                  </div>
                  {buildChecked && (
                    <div className="text-sm text-[#065F46] space-y-1">
                      <p className="font-semibold">{currentExercise.targetText}</p>
                      <p className="font-mono text-xs opacity-90">{currentExercise.reading}</p>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {currentExercise.kind === 'listen_choice' && currentExercise.choices && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[#E4E6EA] bg-[#FAFAF9] p-5">
                <button
                  type="button"
                  onClick={() => handlePlayAudio(false)}
                  className="inline-flex items-center gap-2.5 rounded-xl bg-[#2563EB] px-5 py-3 text-sm font-semibold text-white hover:bg-[#1D4ED8] transition-colors whitespace-nowrap"
                >
                  <Volume2 className="h-4 w-4" />
                  {isSpeakingAudio ? 'Reproduzindo áudio...' : 'Ouvir frase'}
                </button>
                <button
                  type="button"
                  onClick={() => handlePlayAudio(true)}
                  className="inline-flex items-center gap-2 rounded-xl border border-[#E4E6EA] bg-white px-4 py-3 text-sm font-medium text-[#475569] hover:text-[#141619] transition-colors whitespace-nowrap"
                >
                  <Turtle className="h-4 w-4" />
                  Modo lento
                </button>
              </div>

              <div className="space-y-2.5">
                {currentExercise.choices.map((choice, idx) => {
                  const isSelected = selectedChoiceIdx === idx;
                  const showCorrect = isSelected && choice.isCorrect;
                  const showWrong = isSelected && !choice.isCorrect;

                  return (
                    <button
                      key={choice.text}
                      type="button"
                      onClick={() => handleSelectChoice(idx)}
                      className={`w-full rounded-xl border p-4 text-left transition-colors ${
                        showCorrect
                          ? 'border-[#059669] bg-[#ECFDF5]'
                          : showWrong
                            ? 'border-[#DC2626] bg-[#FEF2F2]'
                            : 'border-[#E4E6EA] bg-white hover:border-[#2563EB]/60 hover:bg-[#FAFAF9]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="space-y-1">
                          <p className="text-base font-medium text-[#141619]">{choice.text}</p>
                          {(!currentExercise.hideChoiceReading || isSelected || stepCompleted) && (
                            <p className="font-mono text-xs text-[#64748B]">{choice.reading}</p>
                          )}
                          {isSelected && (
                            <p
                              className={`text-xs font-medium pt-1 ${
                                choice.isCorrect ? 'text-[#059669]' : 'text-[#DC2626]'
                              }`}
                            >
                              {choice.isCorrect ? 'Correto: ' : 'Incorreto: '}
                              {choice.meaningPt}
                            </p>
                          )}
                        </div>
                        {showCorrect && <CheckCircle2 className="h-5 w-5 text-[#059669] shrink-0" />}
                        {showWrong && <XCircle className="h-5 w-5 text-[#DC2626] shrink-0" />}
                      </div>
                    </button>
                  );
                })}
              </div>

              {stepCompleted && (
                <div className="rounded-xl border border-[#E4E6EA] bg-[#FAFAF9] p-4 text-xs text-[#475569] space-y-1">
                  <p className="font-semibold text-[#141619]">Transcrição do áudio:</p>
                  <p className="text-sm font-medium text-[#141619]">{currentExercise.targetText}</p>
                  <p className="font-mono">{currentExercise.reading}</p>
                </div>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E4E6EA] pt-5">
            <span className="text-xs text-[#64748B]">
              {stepCompleted
                ? 'Etapa validada — pronto para avançar.'
                : 'Complete o exercício acima ou avance quando quiser revisar depois.'}
            </span>
            <button
              type="button"
              onClick={handleNext}
              className={`inline-flex items-center gap-2 rounded-lg px-5 py-2.5 text-sm font-semibold transition-colors whitespace-nowrap ${
                stepCompleted
                  ? 'bg-[#2563EB] text-white hover:bg-[#1D4ED8]'
                  : 'border border-[#E4E6EA] bg-white text-[#475569] hover:text-[#141619]'
              }`}
            >
              {stepIndex < lesson.exercises.length - 1 ? 'Próximo exercício' : 'Concluir lição'}
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        <aside className="lg:col-span-4 rounded-2xl border border-[#E4E6EA] bg-white p-6 space-y-5">
          <div className="space-y-1.5">
            <p className="text-xs font-medium text-[#64748B]">Contexto da lição</p>
            <h3 className="text-lg font-semibold text-[#141619]">{lesson.scenario}</h3>
            <p className="text-xs text-[#64748B]">
              Recompensa: +{lesson.xpReward} XP · {lesson.durationMin} min estimados
            </p>
          </div>

          <div className="border-t border-[#E4E6EA] pt-4 space-y-2">
            <p className="text-xs font-semibold text-[#141619]">Guia de pronúncia</p>
            <p className="text-sm text-[#475569] leading-relaxed">
              {currentExercise.hideChoiceReading && !stepCompleted && selectedChoiceIdx === null
                ? 'A dica aparece depois que você responder.'
                : currentExercise.phoneticTip}
            </p>
          </div>

          <div className="border-t border-[#E4E6EA] pt-4 space-y-2">
            <p className="text-xs font-semibold text-[#141619]">Correção 100% local</p>
            <p className="text-xs text-[#64748B] leading-relaxed">
              Esta lição compara sua fala usando regras fonéticas locais no navegador — funciona sem custo e sem depender de IA externa.
            </p>
          </div>
        </aside>
      </div>
    </section>
  );
}
