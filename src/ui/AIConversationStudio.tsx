import {useEffect, useRef, useState} from 'react';
import {
  Info,
  Loader2,
  Mic,
  MicOff,
  RotateCcw,
  Send,
  Volume2,
  VolumeX,
  WifiOff,
} from 'lucide-react';
import {LANGUAGES, LEVEL_LABELS} from '../data/curriculum';
import {VoiceRecognizer} from '../speech/recognition';
import {speakPhrase, stopSpeaking} from '../speech/synthesis';
import type {ChatTurn, LanguageCode, ProficiencyLevel} from '../types/language';

interface AIConversationStudioProps {
  language: LanguageCode;
  level: ProficiencyLevel;
  isOfflineEffective: boolean;
  onChangeLevel: (level: ProficiencyLevel) => void;
  onEarnChatXp: (xp: number) => void;
  onGoToOfflineLessons: () => void;
}

const SCENARIOS = [
  'Café e restaurantes',
  'Viagem, trem e direções',
  'Apresentação pessoal e trabalho',
  'Conversa cotidiana e cultura',
];

interface ChatApiResponse {
  provider?: string;
  replyTarget: string;
  reading: string;
  translationPt: string;
  correctionPt: string;
  suggestedReplyTarget: string;
  suggestedReplyReading: string;
  error?: string;
}

export function AIConversationStudio({
  language,
  level,
  isOfflineEffective,
  onChangeLevel,
  onEarnChatXp,
  onGoToOfflineLessons,
}: AIConversationStudioProps) {
  const lang = LANGUAGES[language];
  const recognizerRef = useRef<VoiceRecognizer | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const [scenario, setScenario] = useState(SCENARIOS[0]);
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [messages, setMessages] = useState<ChatTurn[]>([]);
  const [suggestion, setSuggestion] = useState<{text: string; reading: string} | null>(null);
  const [inputText, setInputText] = useState('');
  const [isListening, setIsListening] = useState(false);
  const [interimText, setInterimText] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    recognizerRef.current = new VoiceRecognizer();
    return () => {
      recognizerRef.current?.stop();
      stopSpeaking();
    };
  }, []);

  const resetConversation = () => {
    stopSpeaking();
    recognizerRef.current?.stop();
    setIsListening(false);
    setErrorMsg(null);
    setSuggestion(null);
    setMessages([
      {
        id: `welcome-${language}-${Date.now()}`,
        role: 'tutor',
        targetText: lang.tutorGreeting,
        reading: lang.tutorGreetingReading,
        translationPt: lang.tutorGreetingPt,
        timestamp: new Date().toLocaleTimeString('pt-BR', {hour: '2-digit', minute: '2-digit'}),
      },
    ]);
  };

  useEffect(() => {
    resetConversation();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [language, scenario]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({behavior: 'smooth'});
  }, [messages, isSending]);

  const sendMessage = async (rawText: string) => {
    const trimmed = rawText.trim();
    if (!trimmed || isSending) return;

    if (isOfflineEffective) {
      setErrorMsg('A conversa com IA precisa de conexão com a internet. Use suas lições offline enquanto estiver desconectado.');
      return;
    }

    setErrorMsg(null);
    setInputText('');
    const userTurn: ChatTurn = {
      id: `user-${Date.now()}`,
      role: 'user',
      targetText: trimmed,
      timestamp: new Date().toLocaleTimeString('pt-BR', {hour: '2-digit', minute: '2-digit'}),
    };

    const nextHistory = [...messages, userTurn];
    setMessages(nextHistory);
    setIsSending(true);

    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          language,
          level,
          scenario,
          message: trimmed,
          history: messages.map((m) => ({role: m.role, text: m.targetText})),
        }),
      });

      const data = (await response.json()) as ChatApiResponse;

      if (!response.ok) {
        setErrorMsg(data.error || 'Erro ao comunicar com o tutor de IA.');
        setIsSending(false);
        return;
      }

      const tutorTurn: ChatTurn = {
        id: `tutor-${Date.now()}`,
        role: 'tutor',
        targetText: data.replyTarget,
        reading: data.reading,
        translationPt: data.translationPt,
        correctionPt: data.correctionPt?.trim() || null,
        timestamp: new Date().toLocaleTimeString('pt-BR', {hour: '2-digit', minute: '2-digit'}),
      };

      setMessages((prev) => [...prev, tutorTurn]);
      if (data.suggestedReplyTarget) {
        setSuggestion({
          text: data.suggestedReplyTarget,
          reading: data.suggestedReplyReading || '',
        });
      }
      onEarnChatXp(10);

      if (autoSpeak && data.replyTarget) {
        speakPhrase(data.replyTarget, lang.bcp47, {rate: 0.94});
      }
    } catch {
      setErrorMsg('Falha de rede ao conectar ao servidor de conversa. Verifique sua conexão.');
    } finally {
      setIsSending(false);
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
    setErrorMsg(null);
    setInterimText('');

    recognizerRef.current.start(lang.bcp47, {
      onStart: () => setIsListening(true),
      onInterim: (t) => setInterimText(t),
      onResult: (finalTranscript) => {
        setInterimText('');
        setInputText(finalTranscript);
        void sendMessage(finalTranscript);
      },
      onError: (msg) => {
        setErrorMsg(msg);
        setIsListening(false);
      },
      onEnd: () => setIsListening(false),
    });
  };

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-[#2563EB]">
            Conversa livre em tempo real · {lang.tutorName} ({lang.city})
          </p>
          <h2 className="text-2xl md:text-3xl font-semibold tracking-tight text-[#141619]">
            Pratique {lang.name} com correção instantânea
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => {
              if (autoSpeak) stopSpeaking();
              setAutoSpeak((v) => !v);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E4E6EA] bg-white px-3.5 py-2 text-xs font-medium text-[#334155] hover:bg-[#FAFAF9] whitespace-nowrap"
          >
            {autoSpeak ? <Volume2 className="h-3.5 w-3.5 text-[#2563EB]" /> : <VolumeX className="h-3.5 w-3.5" />}
            {autoSpeak ? 'Leitura automática ativa' : 'Leitura automática pausada'}
          </button>

          <button
            type="button"
            onClick={resetConversation}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E4E6EA] bg-white px-3.5 py-2 text-xs font-medium text-[#334155] hover:bg-[#FAFAF9] whitespace-nowrap"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reiniciar conversa
          </button>
        </div>
      </div>

      <div className="rounded-xl border border-[#E4E6EA] bg-[#FAFAF9] px-4 py-3 flex items-start gap-2.5 text-xs text-[#475569]">
        <Info className="h-4 w-4 text-[#64748B] shrink-0 mt-0.5" aria-hidden="true" />
        <p className="leading-relaxed">
          <span className="font-semibold text-[#141619]">Aviso de privacidade: </span>
          A conversa livre utiliza a API Gemini e as mensagens enviadas no plano gratuito podem ser usadas pelo Google para aprimorar modelos. Não digite dados pessoais, documentos ou senhas.
        </p>
      </div>

      {isOfflineEffective ? (
        <div className="rounded-2xl border border-[#E4E6EA] bg-white p-8 text-center space-y-4">
          <WifiOff className="h-8 w-8 text-[#64748B] mx-auto" />
          <div className="space-y-1">
            <h3 className="text-lg font-semibold text-[#141619]">Modo offline ativo</h3>
            <p className="text-sm text-[#475569] max-w-md mx-auto">
              A conversa com o tutor de IA precisa de internet, mas suas lições e diálogos baixados continuam funcionando normalmente.
            </p>
          </div>
          <button
            type="button"
            onClick={onGoToOfflineLessons}
            className="rounded-lg bg-[#2563EB] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#1D4ED8]"
          >
            Ir para lições offline
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-8 rounded-2xl border border-[#E4E6EA] bg-white flex flex-col min-h-[540px]">
            <div className="flex-1 overflow-y-auto p-6 space-y-4 max-h-[460px]">
              {messages.map((msg) => {
                const isTutor = msg.role === 'tutor';
                return (
                  <div
                    key={msg.id}
                    className={`rounded-xl border p-4 space-y-2 ${
                      isTutor
                        ? 'border-[#E4E6EA] bg-[#FAFAF9] mr-4 sm:mr-10'
                        : 'border-[#BFDBFE] bg-[#EFF6FF]/60 ml-4 sm:ml-10'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs text-[#64748B]">
                      <span className="font-semibold text-[#141619]">
                        {isTutor ? `${lang.tutorName} · ${lang.name}` : 'Você'}
                      </span>
                      <div className="flex items-center gap-3">
                        <span className="font-mono tabular-nums">{msg.timestamp}</span>
                        {isTutor && (
                          <button
                            type="button"
                            onClick={() => speakPhrase(msg.targetText, lang.bcp47, {rate: 0.94})}
                            className="inline-flex items-center gap-1 font-medium text-[#2563EB] hover:text-[#1D4ED8]"
                          >
                            <Volume2 className="h-3.5 w-3.5" />
                            Ouvir
                          </button>
                        )}
                      </div>
                    </div>

                    <p className="text-base font-semibold text-[#141619] leading-relaxed">
                      {msg.targetText}
                    </p>

                    {msg.reading && (
                      <p className="font-mono text-xs text-[#475569]">{msg.reading}</p>
                    )}

                    {msg.translationPt && (
                      <p className="text-xs text-[#64748B]">Tradução: {msg.translationPt}</p>
                    )}

                    {msg.correctionPt && (
                      <div className="border-t border-[#E4E6EA] pt-2.5 text-xs text-[#065F46] leading-relaxed">
                        <span className="font-semibold">Feedback da tutora: </span>
                        {msg.correctionPt}
                      </div>
                    )}
                  </div>
                );
              })}

              {isSending && (
                <div className="flex items-center gap-2 text-xs text-[#64748B] px-2">
                  <Loader2 className="h-4 w-4 animate-spin text-[#2563EB]" />
                  <span>{lang.tutorName} está preparando a resposta e avaliando sua frase...</span>
                </div>
              )}
              <div ref={bottomRef} />
            </div>

            <div className="border-t border-[#E4E6EA] p-4 space-y-3 bg-[#FAFAF9]/60 rounded-b-2xl">
              {suggestion && (
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#475569]">
                  <span>
                    Sugestão para responder:{' '}
                    <strong className="text-[#141619]">{suggestion.text}</strong>
                    {suggestion.reading ? ` (${suggestion.reading})` : ''}
                  </span>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => speakPhrase(suggestion.text, lang.bcp47, {rate: 0.85})}
                      className="font-medium text-[#475569] hover:text-[#141619]"
                    >
                      Ouvir
                    </button>
                    <button
                      type="button"
                      onClick={() => setInputText(suggestion.text)}
                      className="font-semibold text-[#2563EB] hover:text-[#1D4ED8]"
                    >
                      Usar frase
                    </button>
                  </div>
                </div>
              )}

              {isListening && (
                <p className="text-xs font-medium text-[#2563EB]">
                  Ouvindo em {lang.name}... {interimText ? `“${interimText}”` : 'Fale naturalmente.'}
                </p>
              )}

              {errorMsg && (
                <p className="rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2 text-xs text-[#991B1B]">
                  {errorMsg}
                </p>
              )}

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void sendMessage(inputText);
                }}
                className="flex items-center gap-2.5"
              >
                <button
                  type="button"
                  onClick={handleToggleMic}
                  className={`inline-flex items-center justify-center rounded-xl p-3 transition-colors shrink-0 ${
                    isListening
                      ? 'bg-[#DC2626] text-white hover:bg-[#B91C1C]'
                      : 'border border-[#E4E6EA] bg-white text-[#141619] hover:border-[#2563EB] hover:text-[#2563EB]'
                  }`}
                  aria-label={isListening ? 'Parar microfone' : 'Falar pelo microfone'}
                  title={isListening ? 'Parar gravação' : 'Falar no microfone'}
                >
                  {isListening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                </button>

                <input
                  type="text"
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  disabled={isSending}
                  placeholder={`Fale no microfone ou escreva em ${lang.name}...`}
                  className="flex-1 rounded-xl border border-[#E4E6EA] bg-white px-4 py-2.5 text-sm text-[#141619] placeholder:text-[#94A3B8] focus:border-[#2563EB]"
                />

                <button
                  type="submit"
                  disabled={isSending || !inputText.trim()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#1D4ED8] disabled:opacity-45 transition-colors whitespace-nowrap shrink-0"
                >
                  <Send className="h-4 w-4" />
                  Enviar
                </button>
              </form>
            </div>
          </div>

          <aside className="lg:col-span-4 rounded-2xl border border-[#E4E6EA] bg-white p-6 space-y-6">
            <div className="flex items-center gap-4">
              <img
                src={lang.image}
                alt={`Ambiente de estudo em ${lang.city}`}
                referrerPolicy="no-referrer"
                className="h-14 w-14 rounded-xl object-cover shrink-0 border border-[#E4E6EA]"
              />
              <div>
                <p className="text-base font-semibold text-[#141619]">{lang.tutorName}</p>
                <p className="text-xs text-[#64748B]">{lang.tutorRole}</p>
              </div>
            </div>

            <div className="space-y-2 border-t border-[#E4E6EA] pt-5">
              <label className="text-xs font-semibold text-[#141619] block">
                Cenário da conversa
              </label>
              <div className="space-y-1.5">
                {SCENARIOS.map((item) => (
                  <button
                    key={item}
                    type="button"
                    onClick={() => setScenario(item)}
                    className={`w-full rounded-lg px-3 py-2 text-left text-xs font-medium transition-colors ${
                      scenario === item
                        ? 'bg-[#EFF6FF] text-[#1D4ED8]'
                        : 'text-[#475569] hover:bg-[#F7F7F5] hover:text-[#141619]'
                    }`}
                  >
                    {item}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2 border-t border-[#E4E6EA] pt-5">
              <label className="text-xs font-semibold text-[#141619] block">
                Nível do vocabulário
              </label>
              <div className="grid grid-cols-3 gap-1.5 p-1 rounded-lg bg-[#F7F7F5]">
                {(['iniciante', 'basico', 'intermediario'] as ProficiencyLevel[]).map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => onChangeLevel(lvl)}
                    className={`rounded-md py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                      level === lvl
                        ? 'bg-white text-[#141619] shadow-xs'
                        : 'text-[#64748B] hover:text-[#141619]'
                    }`}
                  >
                    {LEVEL_LABELS[lvl].code}
                  </button>
                ))}
              </div>
            </div>

            <div className="border-t border-[#E4E6EA] pt-4 text-xs text-[#64748B] leading-relaxed">
              Cada turno respondido soma <strong className="text-[#141619]">+10 XP</strong> no seu progresso diário e no ranking da liga.
            </div>
          </aside>
        </div>
      )}
    </section>
  );
}
