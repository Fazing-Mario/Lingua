export interface SpeechRecognitionCallbacks {
  onStart?: () => void;
  onInterim?: (transcript: string) => void;
  onResult: (transcript: string, confidence: number) => void;
  onError?: (friendlyMessagePt: string) => void;
  onEnd?: () => void;
}

interface BrowserSpeechRecognitionAlternative {
  transcript: string;
  confidence: number;
}

interface BrowserSpeechRecognitionResult {
  isFinal: boolean;
  0: BrowserSpeechRecognitionAlternative;
  length: number;
}

interface BrowserSpeechRecognitionEvent {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: BrowserSpeechRecognitionResult;
  };
}

interface BrowserSpeechRecognitionErrorEvent {
  error: string;
}

interface BrowserSpeechRecognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onstart: (() => void) | null;
  onresult: ((event: BrowserSpeechRecognitionEvent) => void) | null;
  onerror: ((event: BrowserSpeechRecognitionErrorEvent) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionConstructor = new () => BrowserSpeechRecognition;

function getRecognitionConstructor(): SpeechRecognitionConstructor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

export function isSpeechRecognitionSupported(): boolean {
  return getRecognitionConstructor() !== null;
}

function mapErrorToPortuguese(errorCode: string): string {
  switch (errorCode) {
    case 'not-allowed':
    case 'service-not-allowed':
      return 'Permissão de microfone bloqueada. Libere o acesso no navegador ou digite sua resposta abaixo.';
    case 'no-speech':
      return 'Nenhuma fala detectada. Fale um pouco mais próximo do microfone e tente novamente.';
    case 'audio-capture':
      return 'Microfone não encontrado neste dispositivo. Você pode usar o campo de texto como alternativa.';
    case 'network':
      return 'O reconhecimento de voz do navegador precisa de conexão ativa. Use o campo de texto no modo offline.';
    case 'aborted':
      return 'Gravação interrompida.';
    default:
      return 'Não foi possível capturar o áudio agora. Tente novamente ou digite a frase.';
  }
}

export class VoiceRecognizer {
  private instance: BrowserSpeechRecognition | null = null;
  private isListening = false;

  public start(langBcp47: string, callbacks: SpeechRecognitionCallbacks): boolean {
    const Ctor = getRecognitionConstructor();
    if (!Ctor) {
      callbacks.onError?.(
        'Seu navegador não oferece reconhecimento de voz nativo (recomendado: Chrome ou Edge). Você pode digitar para testar a correção.'
      );
      return false;
    }

    this.stop();

    const recognition = new Ctor();
    recognition.lang = langBcp47;
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => {
      this.isListening = true;
      callbacks.onStart?.();
    };

    recognition.onresult = (event: BrowserSpeechRecognitionEvent) => {
      let interim = '';
      let finalTranscript = '';
      let confidence = 0.9;

      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        const alt = result[0];
        if (result.isFinal) {
          finalTranscript += alt.transcript;
          confidence = alt.confidence || 0.9;
        } else {
          interim += alt.transcript;
        }
      }

      if (interim.trim()) {
        callbacks.onInterim?.(interim.trim());
      }
      if (finalTranscript.trim()) {
        callbacks.onResult(finalTranscript.trim(), confidence);
      }
    };

    recognition.onerror = (event: BrowserSpeechRecognitionErrorEvent) => {
      this.isListening = false;
      if (event.error !== 'aborted') {
        callbacks.onError?.(mapErrorToPortuguese(event.error));
      }
    };

    recognition.onend = () => {
      this.isListening = false;
      callbacks.onEnd?.();
    };

    this.instance = recognition;

    try {
      recognition.start();
      return true;
    } catch {
      this.isListening = false;
      callbacks.onError?.('Não foi possível iniciar o microfone. Tente clicar novamente.');
      return false;
    }
  }

  public stop(): void {
    if (this.instance && this.isListening) {
      try {
        this.instance.stop();
      } catch {
        // Ignore stop errors if already ended
      }
    }
    this.isListening = false;
    this.instance = null;
  }

  public get active(): boolean {
    return this.isListening;
  }
}
