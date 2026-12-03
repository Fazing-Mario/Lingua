import {useEffect, useRef, useState} from 'react';
import {CheckCircle2, Mic, MicOff, Play, RotateCcw, Timer, Volume2, XCircle} from 'lucide-react';
import {comparePronunciation} from '../correction/compare';
import {LANGUAGES, SPRINT_QUESTIONS} from '../data/curriculum';
import {VoiceRecognizer} from '../speech/recognition';
import {speakPhrase, stopSpeaking} from '../speech/synthesis';
import type {LanguageCode} from '../types/language';

interface QuickSprintViewProps {
  language: LanguageCode;
  bestSprintScore: number;
  onFinishSprint: (score: number, xpEarned: number) => void;
}

const SPRINT_SECONDS = 60;

export function QuickSprintView({
  language,
  bestSprintScore,
  onFinishSprint,
}: QuickSprintViewProps) {
  const lang = LANGUAGES[language];
  const questions = SPRINT_QUESTIONS[language];
  const recognizerRef = useRef<VoiceRecognizer | null>(null);

  const [phase, setPhase] = useState<'ready' | 'running' | 'done'>('ready');
  const [secondsLeft, setSecondsLeft] = useState(SPRINT_SECONDS);
  const [qIndex, setQIndex] = useState(0);
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [hits, setHits] = useState(0);
  const [attempts, setAttempts] = useState(0);
  const [feedback, setFeedback] = useState<{ok: boolean; text: string} | null>(null);
  const [isListening, setIsListening] = useState(false);
  const [quickInput, setQuickInput] = useState('');

  const scoreRef = useRef(0);
  scoreRef.current = score;

  useEffect(() => {
    recognizerRef.current = new VoiceRecognizer();
    return () => {
      recognizerRef.current?.stop();
      stopSpeaking();
    };
  }, []);

  useEffect(() => {
    setPhase('ready');
    setSecondsLeft(SPRINT_SECONDS);
    stopSpeaking();
    recognizerRef.current?.stop();
  }, [language]);

  useEffect(() => {
    if (phase !== 'running') return;
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          recognizerRef.current?.stop();
          stopSpeaking();
          setPhase('done');
          const finalScore = scoreRef.current;
          const xpEarned = Math.max(10, Math.round(finalScore * 0.6));
          onFinishSprint(finalScore, xpEarned);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [phase, onFinishSprint]);

  const currentQuestion = questions[qIndex % questions.length];

  const startSprint = () => {
    setScore(0);
    setCombo(0);
    setHits(0);
    setAttempts(0);
    setQIndex(0);
    setFeedback(null);
    setQuickInput('');
    setSecondsLeft(SPRINT_SECONDS);
    setPhase('running');
    const first = questions[0];
    if (first?.mode === 'listen') {
      speakPhrase(first.targetText, lang.bcp47, {rate: 0.96});
    }
  };

  const advanceQuestion = (wasHit: boolean, detailText: string) => {
    setAttempts((a) => a + 1);
    if (wasHit) {
      const nextCombo = combo + 1;
      const multiplier = nextCombo >= 4 ? 3 : nextCombo >= 2 ? 2 : 1;
      const points = 15 * multiplier;
      setCombo(nextCombo);
      setHits((h) => h + 1);
      setScore((s) => s + points);
      setFeedback({ok: true, text: `+${points} pts (combo ${multiplier}x) · ${detailText}`});
    } else {
      setCombo(0);
      setFeedback({ok: false, text: detailText});
    }

    setQuickInput('');
    window.setTimeout(() => {
      setQIndex((prev) => {
        const next = prev + 1;
        const upcoming = questions[next % questions.length];
        if (upcoming?.mode === 'listen') {
          speakPhrase(upcoming.targetText, lang.bcp47, {rate: 0.96});
        }
        return next;
      });
    }, 650);
  };

  const evaluateSpokenAnswer = (text: string) => {
    if (!currentQuestion || phase !== 'running') return;
    const res = comparePronunciation(
      text,
      currentQuestion.targetText,
      language,
      currentQuestion.acceptedVariants
    );
    if (res.passed) {
      advanceQuestion(true, `Precisão ${res.accuracy}%`);
    } else {
      advanceQuestion(false, `Precisão ${res.accuracy}% — esperado: ${currentQuestion.targetText}`);
    }
  };

  const handleToggleMic = () => {
    if (!recognizerRef.current || phase !== 'running') return;
    if (isListening) {
      recognizerRef.current.stop();
      setIsListening(false);
      return;
    }
    stopSpeaking();
    recognizerRef.current.start(lang.bcp47, {
      onStart: () => setIsListening(true),
      onResult: (transcript) => {
        setQuickInput(transcript);
        evaluateSpokenAnswer(transcript);
      },
      onError: () => setIsListening(false),
      onEnd: () => setIsListening(false),
    });
  };

  if (phase === 'ready') {
    return (
      <section className="mx-auto max-w-3xl rounded-2xl border border-[#E4E6EA] bg-white p-8 md:p-10 space-y-6">
        <div className="space-y-2">
          <p className="text-xs font-medium text-[#2563EB]">
            Desafio Rápido · {lang.name} · 60 segundos
          </p>
          <h2 className="text-2xl md:text-3xl font-semibold tracking-tight text-[#141619]">
            Sprint de Reflexo Auditivo e Pronúncia
          </h2>
          <p className="text-sm text-[#475569] leading-relaxed">
            Responda o máximo de desafios curtos em 60 segundos alternando fala e escuta. Sequências de acertos ativam multiplicadores de combo até 3x para acelerar sua subida no ranking diário.
          </p>
        </div>

        <div className="grid grid-cols-3 gap-4 border-y border-[#E4E6EA] py-5">
          <div>
            <p className="text-xs text-[#64748B]">Duração</p>
            <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-[#141619]">60s</p>
          </div>
          <div>
            <p className="text-xs text-[#64748B]">Multiplicador máx.</p>
            <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-[#2563EB]">3x</p>
          </div>
          <div>
            <p className="text-xs text-[#64748B]">Seu recorde</p>
            <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-[#141619]">
              {bestSprintScore} pts
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={startSprint}
          className="inline-flex items-center gap-2 rounded-xl bg-[#2563EB] px-6 py-3 text-sm font-semibold text-white hover:bg-[#1D4ED8] transition-colors whitespace-nowrap"
        >
          <Play className="h-4 w-4" />
          Iniciar desafio de 60s
        </button>
      </section>
    );
  }

  if (phase === 'done') {
    const xpEarned = Math.max(10, Math.round(score * 0.6));
    const hitRate = attempts > 0 ? Math.round((hits / attempts) * 100) : 0;

    return (
      <section className="mx-auto max-w-2xl rounded-2xl border border-[#E4E6EA] bg-white p-8 md:p-10 space-y-6">
        <div className="space-y-2">
          <p className="text-xs font-medium text-[#059669]">Sprint encerrado · {lang.name}</p>
          <h2 className="text-2xl md:text-3xl font-semibold text-[#141619]">
            Você marcou {score} pontos
          </h2>
          <p className="text-sm text-[#475569]">
            +{xpEarned} XP foram somados ao seu total de hoje e ao Ranking Diário.
          </p>
        </div>

        <div className="grid grid-cols-3 gap-4 border-y border-[#E4E6EA] py-5">
          <div>
            <p className="text-xs text-[#64748B]">XP ganho</p>
            <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#2563EB]">
              +{xpEarned}
            </p>
          </div>
          <div>
            <p className="text-xs text-[#64748B]">Acertos</p>
            <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#141619]">
              {hits}/{attempts}
            </p>
          </div>
          <div>
            <p className="text-xs text-[#64748B]">Aproveitamento</p>
            <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#141619]">
              {hitRate}%
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={startSprint}
          className="inline-flex items-center gap-2 rounded-xl bg-[#2563EB] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#1D4ED8] transition-colors"
        >
          <RotateCcw className="h-4 w-4" />
          Jogar novo sprint
        </button>
      </section>
    );
  }

  const multiplier = combo >= 4 ? 3 : combo >= 2 ? 2 : 1;

  return (
    <section className="mx-auto max-w-3xl rounded-2xl border border-[#E4E6EA] bg-white p-6 md:p-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E4E6EA] pb-4">
        <div className="flex items-center gap-3">
          <Timer className={`h-5 w-5 ${secondsLeft <= 10 ? 'text-[#DC2626]' : 'text-[#2563EB]'}`} />
          <span
            className={`font-mono text-2xl font-semibold tabular-nums ${
              secondsLeft <= 10 ? 'text-[#DC2626]' : 'text-[#141619]'
            }`}
          >
            {String(secondsLeft).padStart(2, '0')}s
          </span>
          <span className="text-slate-300" aria-hidden="true">
            ·
          </span>
          <span className="font-mono text-sm font-medium tabular-nums text-[#475569]">
            {score} pts · Combo {multiplier}x
          </span>
        </div>

        <button
          type="button"
          onClick={() => {
            recognizerRef.current?.stop();
            stopSpeaking();
            setPhase('ready');
          }}
          className="text-xs font-medium text-[#64748B] hover:text-[#141619]"
        >
          Encerrar
        </button>
      </div>

      <div className="space-y-4">
        <p className="text-xs font-medium text-[#2563EB]">
          {currentQuestion.mode === 'speak' ? 'Fala rápida' : 'Escuta rápida'} · {lang.name}
        </p>
        <h3 className="text-xl md:text-2xl font-semibold text-[#141619]">
          {currentQuestion.promptPt}
        </h3>

        {currentQuestion.mode === 'speak' ? (
          <div className="space-y-4">
            <div className="rounded-xl border border-[#E4E6EA] bg-[#FAFAF9] p-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xl font-semibold text-[#141619]">{currentQuestion.targetText}</p>
                <p className="font-mono text-xs text-[#64748B] mt-1">{currentQuestion.reading}</p>
              </div>
              <button
                type="button"
                onClick={() => speakPhrase(currentQuestion.targetText, lang.bcp47, {rate: 0.96})}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E4E6EA] bg-white px-3.5 py-2 text-xs font-medium text-[#141619] hover:bg-[#F7F7F5]"
              >
                <Volume2 className="h-3.5 w-3.5 text-[#2563EB]" />
                Ouvir
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handleToggleMic}
                className={`inline-flex items-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold transition-colors ${
                  isListening ? 'bg-[#DC2626] text-white' : 'bg-[#2563EB] text-white hover:bg-[#1D4ED8]'
                }`}
              >
                {isListening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                {isListening ? 'Parar' : 'Falar resposta'}
              </button>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (quickInput.trim()) evaluateSpokenAnswer(quickInput.trim());
                }}
                className="flex flex-1 min-w-[220px] gap-2"
              >
                <input
                  type="text"
                  value={quickInput}
                  onChange={(e) => setQuickInput(e.target.value)}
                  placeholder="Ou digite rápido e aperte Enter..."
                  className="flex-1 rounded-lg border border-[#E4E6EA] px-3 py-2 text-sm text-[#141619]"
                />
                <button
                  type="submit"
                  className="rounded-lg border border-[#E4E6EA] px-3.5 py-2 text-xs font-semibold text-[#141619] hover:bg-[#F7F7F5]"
                >
                  OK
                </button>
              </form>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <button
              type="button"
              onClick={() => speakPhrase(currentQuestion.targetText, lang.bcp47, {rate: 0.96})}
              className="inline-flex items-center gap-2 rounded-xl bg-[#2563EB] px-5 py-3 text-sm font-semibold text-white hover:bg-[#1D4ED8]"
            >
              <Volume2 className="h-4 w-4" />
              Ouvir áudio novamente
            </button>

            <div className="grid grid-cols-1 gap-2.5">
              {currentQuestion.options?.map((opt) => (
                <button
                  key={opt.label}
                  type="button"
                  onClick={() =>
                    advanceQuestion(
                      opt.isCorrect,
                      opt.isCorrect ? currentQuestion.targetText : `Correto: ${currentQuestion.targetText}`
                    )
                  }
                  className="rounded-xl border border-[#E4E6EA] bg-white px-4 py-3.5 text-left text-sm font-medium text-[#141619] hover:border-[#2563EB] hover:bg-[#EFF6FF]/40 transition-colors"
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {feedback && (
          <div
            className={`flex items-center gap-2 rounded-xl border px-4 py-3 text-sm font-medium ${
              feedback.ok
                ? 'border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46]'
                : 'border-[#FECACA] bg-[#FEF2F2] text-[#991B1B]'
            }`}
          >
            {feedback.ok ? (
              <CheckCircle2 className="h-4 w-4 text-[#059669] shrink-0" />
            ) : (
              <XCircle className="h-4 w-4 text-[#DC2626] shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
        )}
      </div>
    </section>
  );
}
