import {useEffect, useRef, useState} from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Download,
  Eye,
  Mic,
  MicOff,
  RotateCcw,
  Turtle,
  Volume2,
} from 'lucide-react';
import {comparePronunciation} from '../correction/compare';
import {LANGUAGES, LEVEL_LABELS, getDialogsForLanguage} from '../data/curriculum';
import {VoiceRecognizer} from '../speech/recognition';
import {speakPhrase, stopSpeaking} from '../speech/synthesis';
import type {LanguageCode, PronunciationComparison, ScriptedDialog} from '../types/language';
import {PronunciationDiffView} from './PronunciationDiffView';

interface DialogStudioProps {
  language: LanguageCode;
  completedDialogIds: string[];
  offlinePackIds: string[];
  isOfflineEffective: boolean;
  onToggleOfflinePack: (packId: string) => void;
  onRecordPronunciation: (payload: {
    id: string;
    language: LanguageCode;
    targetText: string;
    reading: string;
    meaningPt: string;
    acceptedVariants?: string[];
    phoneticTip?: string;
    accuracy: number;
  }) => void;
  onCompleteDialog: (dialogId: string, xp: number) => void;
}

export function DialogStudio({
  language,
  completedDialogIds,
  offlinePackIds,
  isOfflineEffective,
  onToggleOfflinePack,
  onRecordPronunciation,
  onCompleteDialog,
}: DialogStudioProps) {
  const dialogs = getDialogsForLanguage(language);
  const lang = LANGUAGES[language];
  const recognizerRef = useRef<VoiceRecognizer | null>(null);

  const [activeDialog, setActiveDialog] = useState<ScriptedDialog | null>(null);
  const [visibleTurnIndex, setVisibleTurnIndex] = useState(1);
  const [showTranslations, setShowTranslations] = useState(true);
  const [isListening, setIsListening] = useState(false);
  const [interimText, setInterimText] = useState('');
  const [typedReply, setTypedReply] = useState('');
  const [micError, setMicError] = useState<string | null>(null);
  const [lastComparison, setLastComparison] = useState<PronunciationComparison | null>(null);
  const [dialogDone, setDialogDone] = useState(false);

  useEffect(() => {
    setActiveDialog(null);
    stopSpeaking();
    recognizerRef.current?.stop();
  }, [language]);

  useEffect(() => {
    recognizerRef.current = new VoiceRecognizer();
    return () => {
      recognizerRef.current?.stop();
      stopSpeaking();
    };
  }, []);

  const startDialog = (dlg: ScriptedDialog) => {
    setActiveDialog(dlg);
    setVisibleTurnIndex(1); // Shows partner turn 0 and awaits user turn 1
    setLastComparison(null);
    setTypedReply('');
    setMicError(null);
    setDialogDone(false);
    if (dlg.turns[0]) {
      speakPhrase(dlg.turns[0].text, lang.bcp47, {rate: 0.94});
    }
  };

  if (!activeDialog) {
    return (
      <section className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-1.5">
            <p className="text-xs font-medium text-[#2563EB]">
              Simulação guiada · {lang.name} ({lang.city})
            </p>
            <h2 className="text-2xl md:text-3xl font-semibold tracking-tight text-[#141619]">
              Diálogos roteirizados da vida real
            </h2>
            <p className="text-sm text-[#475569] max-w-2xl">
              Pratique turnos reais de restaurantes, cafeterias e viagens. Ouça a fala nativa, responda pelo microfone e receba correção imediata palavra por palavra.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {dialogs.map((dlg) => {
            const isCompleted = completedDialogIds.includes(dlg.id);
            const isDownloaded = offlinePackIds.includes(dlg.id);
            const blockedOffline = isOfflineEffective && !isDownloaded;

            return (
              <article
                key={dlg.id}
                className="rounded-2xl border border-[#E4E6EA] bg-white p-6 flex flex-col justify-between gap-5"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-3 text-xs text-[#64748B]">
                    <span>
                      {dlg.location} · {LEVEL_LABELS[dlg.level].code} · +{dlg.xpReward} XP
                    </span>
                    {isCompleted && (
                      <span className="inline-flex items-center gap-1 font-medium text-[#059669]">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Concluído
                      </span>
                    )}
                  </div>
                  <h3 className="text-xl font-semibold text-[#141619]">{dlg.title}</h3>
                  <p className="text-sm text-[#475569] leading-relaxed">{dlg.summaryPt}</p>
                  <p className="text-xs text-[#64748B] font-mono tabular-nums">
                    {dlg.turns.length} falas interativas · {dlg.sizeKb} KB offline
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E4E6EA] pt-4">
                  <button
                    type="button"
                    disabled={blockedOffline}
                    onClick={() => startDialog(dlg)}
                    className="rounded-lg bg-[#2563EB] px-4 py-2 text-sm font-medium text-white hover:bg-[#1D4ED8] disabled:opacity-45 transition-colors whitespace-nowrap"
                  >
                    {blockedOffline ? 'Indisponível offline' : 'Iniciar diálogo'}
                  </button>

                  <button
                    type="button"
                    onClick={() => onToggleOfflinePack(dlg.id)}
                    className={`inline-flex items-center gap-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                      isDownloaded
                        ? 'text-[#059669] hover:text-[#047857]'
                        : 'text-[#475569] hover:text-[#141619]'
                    }`}
                  >
                    <Download className="h-3.5 w-3.5" />
                    {isDownloaded ? 'Salvo offline' : 'Baixar offline'}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </section>
    );
  }

  const activeTurn = activeDialog.turns[visibleTurnIndex];
  const transcriptTurns = activeDialog.turns.slice(0, visibleTurnIndex);

  const handleEvaluateUserTurn = (spoken: string) => {
    if (!activeTurn || activeTurn.speaker !== 'user') return;
    const result = comparePronunciation(
      spoken,
      activeTurn.text,
      activeDialog.language,
      activeTurn.acceptedVariants
    );
    setLastComparison(result);
    onRecordPronunciation({
      id: `${activeDialog.id}-${activeTurn.id}`,
      language: activeDialog.language,
      targetText: activeTurn.text,
      reading: activeTurn.reading,
      meaningPt: activeTurn.translationPt,
      acceptedVariants: activeTurn.acceptedVariants,
      phoneticTip: activeTurn.hintPt,
      accuracy: result.accuracy,
    });

    if (result.passed) {
      const nextPartnerIdx = visibleTurnIndex + 1;
      const nextUserIdx = visibleTurnIndex + 2;

      if (nextPartnerIdx >= activeDialog.turns.length) {
        setVisibleTurnIndex(activeDialog.turns.length);
        setDialogDone(true);
        onCompleteDialog(activeDialog.id, activeDialog.xpReward);
      } else {
        const partnerLine = activeDialog.turns[nextPartnerIdx];
        setVisibleTurnIndex(nextUserIdx < activeDialog.turns.length ? nextUserIdx : activeDialog.turns.length);
        setTypedReply('');
        if (partnerLine) {
          setTimeout(() => speakPhrase(partnerLine.text, lang.bcp47, {rate: 0.94}), 350);
        }
        if (nextUserIdx >= activeDialog.turns.length) {
          setDialogDone(true);
          onCompleteDialog(activeDialog.id, activeDialog.xpReward);
        }
      }
    }
  };

  const handleToggleMic = () => {
    if (!recognizerRef.current || !activeTurn) return;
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
      onInterim: (t) => setInterimText(t),
      onResult: (finalText) => {
        setInterimText('');
        setTypedReply(finalText);
        handleEvaluateUserTurn(finalText);
      },
      onError: (msg) => {
        setMicError(msg);
        setIsListening(false);
      },
      onEnd: () => setIsListening(false),
    });
  };

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E4E6EA] pb-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => {
              stopSpeaking();
              recognizerRef.current?.stop();
              setActiveDialog(null);
            }}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[#475569] hover:text-[#141619] whitespace-nowrap"
          >
            <ArrowLeft className="h-4 w-4" />
            Todos os diálogos
          </button>
          <span className="text-slate-300" aria-hidden="true">
            |
          </span>
          <span className="text-sm font-semibold text-[#141619]">{activeDialog.title}</span>
          <span className="hidden sm:inline text-xs text-[#64748B]">· {activeDialog.location}</span>
        </div>

        <button
          type="button"
          onClick={() => setShowTranslations((prev) => !prev)}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#475569] hover:text-[#141619] whitespace-nowrap"
        >
          <Eye className="h-3.5 w-3.5" />
          {showTranslations ? 'Ocultar traduções' : 'Mostrar traduções'}
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 rounded-2xl border border-[#E4E6EA] bg-white p-6 space-y-4">
          <p className="text-xs font-medium text-[#64748B]">Transcrição da cena</p>
          <div className="space-y-3.5">
            {transcriptTurns.map((turn) => {
              const isUser = turn.speaker === 'user';
              return (
                <div
                  key={turn.id}
                  className={`rounded-xl border p-4 space-y-1.5 ${
                    isUser
                      ? 'border-[#BFDBFE] bg-[#EFF6FF]/60 ml-6'
                      : 'border-[#E4E6EA] bg-[#FAFAF9] mr-6'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#475569]">
                      {isUser ? 'Você' : turn.partnerName || lang.tutorName}
                    </span>
                    <button
                      type="button"
                      onClick={() => speakPhrase(turn.text, lang.bcp47, {rate: 0.94})}
                      className="inline-flex items-center gap-1 text-xs font-medium text-[#2563EB] hover:text-[#1D4ED8]"
                    >
                      <Volume2 className="h-3.5 w-3.5" />
                      Ouvir
                    </button>
                  </div>
                  <p className="text-base font-semibold text-[#141619]">{turn.text}</p>
                  <p className="font-mono text-xs text-[#64748B]">{turn.reading}</p>
                  {showTranslations && (
                    <p className="text-xs text-[#475569] pt-0.5">{turn.translationPt}</p>
                  )}
                </div>
              );
            })}
          </div>

          {dialogDone && (
            <div className="rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] p-5 space-y-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#065F46]">
                <CheckCircle2 className="h-5 w-5 text-[#059669]" />
                Diálogo concluído · +{activeDialog.xpReward} XP adicionados!
              </div>
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => startDialog(activeDialog)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-white border border-[#A7F3D0] px-4 py-2 text-xs font-semibold text-[#065F46] hover:bg-[#D1FAE5]"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Repetir cena
                </button>
                <button
                  type="button"
                  onClick={() => setActiveDialog(null)}
                  className="rounded-lg bg-[#059669] px-4 py-2 text-xs font-semibold text-white hover:bg-[#047857]"
                >
                  Escolher outro diálogo
                </button>
              </div>
            </div>
          )}
        </div>

        <aside className="lg:col-span-5 rounded-2xl border border-[#E4E6EA] bg-white p-6 space-y-5">
          {!dialogDone && activeTurn && activeTurn.speaker === 'user' ? (
            <>
              <div className="space-y-1.5">
                <p className="text-xs font-medium text-[#2563EB]">Sua vez de responder</p>
                <p className="text-xl font-semibold text-[#141619]">{activeTurn.text}</p>
                <p className="font-mono text-xs text-[#475569]">{activeTurn.reading}</p>
                <p className="text-sm text-[#475569]">{activeTurn.translationPt}</p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => speakPhrase(activeTurn.text, lang.bcp47, {rate: 0.94})}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#E4E6EA] px-3.5 py-2 text-xs font-medium text-[#141619] hover:bg-[#F7F7F5]"
                >
                  <Volume2 className="h-3.5 w-3.5 text-[#2563EB]" />
                  Ouvir modelo
                </button>
                <button
                  type="button"
                  onClick={() => speakPhrase(activeTurn.text, lang.bcp47, {rate: 0.7})}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#E4E6EA] px-3.5 py-2 text-xs font-medium text-[#475569] hover:bg-[#F7F7F5]"
                >
                  <Turtle className="h-3.5 w-3.5" />
                  Lento (0,7x)
                </button>
              </div>

              <button
                type="button"
                onClick={handleToggleMic}
                className={`w-full inline-flex items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold transition-colors ${
                  isListening
                    ? 'bg-[#DC2626] text-white hover:bg-[#B91C1C]'
                    : 'bg-[#2563EB] text-white hover:bg-[#1D4ED8]'
                }`}
              >
                {isListening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                {isListening ? 'Parar gravação' : 'Responder por voz'}
              </button>

              {isListening && (
                <p className="text-xs font-medium text-[#2563EB]">
                  Capturando áudio... {interimText ? `“${interimText}”` : ''}
                </p>
              )}

              {micError && (
                <p className="rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2 text-xs text-[#991B1B]">
                  {micError}
                </p>
              )}

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (typedReply.trim()) handleEvaluateUserTurn(typedReply.trim());
                }}
                className="flex gap-2"
              >
                <input
                  type="text"
                  value={typedReply}
                  onChange={(e) => setTypedReply(e.target.value)}
                  placeholder="Ou digite sua fala aqui..."
                  className="flex-1 rounded-lg border border-[#E4E6EA] px-3 py-2 text-sm text-[#141619] placeholder:text-[#94A3B8]"
                />
                <button
                  type="submit"
                  className="rounded-lg border border-[#E4E6EA] bg-[#FAFAF9] px-3.5 py-2 text-xs font-semibold text-[#141619] hover:bg-[#F1F5F9] whitespace-nowrap"
                >
                  Enviar
                </button>
              </form>

              {activeTurn.hintPt && (
                <p className="text-xs text-[#64748B] border-t border-[#E4E6EA] pt-3">
                  <span className="font-semibold text-[#141619]">Nota cultural: </span>
                  {activeTurn.hintPt}
                </p>
              )}

              {lastComparison && (
                <PronunciationDiffView
                  result={lastComparison}
                  onReplayModel={() => speakPhrase(activeTurn.text, lang.bcp47, {rate: 0.7})}
                />
              )}
            </>
          ) : (
            <div className="space-y-2">
              <p className="text-sm font-semibold text-[#141619]">Cena finalizada</p>
              <p className="text-xs text-[#64748B] leading-relaxed">
                Você completou todos os turnos deste diálogo. Reproduza qualquer fala à esquerda para consolidar a entonação nativa.
              </p>
            </div>
          )}
        </aside>
      </div>
    </section>
  );
}
