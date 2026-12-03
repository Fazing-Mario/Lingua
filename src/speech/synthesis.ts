export interface SpeakOptions {
  rate?: number;
  pitch?: number;
  onStart?: () => void;
  onEnd?: () => void;
}

export function isSpeechSynthesisSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

function findBestVoice(bcp47: string): SpeechSynthesisVoice | null {
  if (!isSpeechSynthesisSupported()) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return null;

  const normalized = bcp47.toLowerCase();
  const baseLang = normalized.split('-')[0];

  const exact = voices.find((v) => v.lang.toLowerCase() === normalized);
  if (exact) return exact;

  const prefix = voices.find((v) => v.lang.toLowerCase().startsWith(baseLang));
  return prefix || null;
}

export function stopSpeaking(): void {
  if (!isSpeechSynthesisSupported()) return;
  window.speechSynthesis.cancel();
}

export function speakPhrase(text: string, bcp47: string, options: SpeakOptions = {}): void {
  if (!isSpeechSynthesisSupported() || !text.trim()) {
    options.onEnd?.();
    return;
  }

  window.speechSynthesis.cancel();

  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = bcp47;
  utterance.rate = options.rate ?? 0.96;
  utterance.pitch = options.pitch ?? 1;

  const voice = findBestVoice(bcp47);
  if (voice) {
    utterance.voice = voice;
  }

  utterance.onstart = () => options.onStart?.();
  utterance.onend = () => options.onEnd?.();
  utterance.onerror = () => options.onEnd?.();

  window.speechSynthesis.speak(utterance);
}
