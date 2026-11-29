import type { Locale } from '../locale-core';
export interface Recognition {
  lang: string;
  start(): void;
  abort(): void;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
}
export const speechLanguages = {
  en: 'en-IN',
  hi: 'hi-IN',
  kn: 'kn-IN',
  ta: 'ta-IN',
} satisfies Record<Locale, string>;
export function speechSupport(target?: object) {
  const browser = (target ?? (typeof window === 'undefined' ? {} : window)) as {
    SpeechRecognition?: new () => Recognition;
    webkitSpeechRecognition?: new () => Recognition;
    speechSynthesis?: SpeechSynthesis;
    SpeechSynthesisUtterance?: typeof SpeechSynthesisUtterance;
  };
  return {
    recognition: browser.SpeechRecognition ?? browser.webkitSpeechRecognition,
    synthesis:
      browser.speechSynthesis && browser.SpeechSynthesisUtterance
        ? browser.speechSynthesis
        : undefined,
  };
}
