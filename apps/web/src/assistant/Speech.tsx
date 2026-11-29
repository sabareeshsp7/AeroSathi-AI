import { speechSupport, speechLanguages, type Recognition } from './speech-support';
import { useEffect, useRef, useState } from 'react';
import { useLanguage, type Locale } from '../locale-core';

export function Speech({
  onText,
  answer,
  answerLocale,
}: {
  onText: (value: string) => void;
  answer?: string | undefined;
  answerLocale?: Locale | undefined;
}) {
  const { locale, t } = useLanguage();
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [message, setMessage] = useState('');
  const active = useRef<Recognition | null>(null);
  const { recognition: Recognizer, synthesis } = speechSupport();
  useEffect(
    () => () => {
      if (active.current) {
        active.current.onend = null;
        active.current.onerror = null;
        active.current.onresult = null;
        active.current.abort();
      }
      synthesis?.cancel();
    },
    [locale, synthesis],
  );
  function listen() {
    if (!Recognizer) return;
    if (listening) {
      active.current?.abort();
      return;
    }
    setMessage('');
    try {
      const recognizer = new Recognizer();
      recognizer.lang = speechLanguages[locale];
      recognizer.onend = () => {
        setListening(false);
        active.current = null;
      };
      recognizer.onerror = () => {
        setListening(false);
        setMessage('Speech could not be completed.');
      };
      recognizer.onresult = (event) => {
        const transcript = event.results[0]?.[0]?.transcript;
        if (transcript) onText(transcript.slice(0, 400));
      };
      active.current = recognizer;
      recognizer.start();
      setListening(true);
    } catch {
      setMessage('Speech could not be completed.');
    }
  }
  function speak() {
    if (!synthesis || !answer) return;
    if (speaking) {
      synthesis.cancel();
      setSpeaking(false);
      return;
    }
    setMessage('');
    const language = answerLocale ?? locale;
    const voices = synthesis.getVoices();
    const voice =
      voices.find((item) => item.lang === speechLanguages[language]) ??
      voices.find((item) => item.lang.split('-')[0] === language);
    if (!voice) {
      setMessage('No voice is available for this language.');
      return;
    }
    const utterance = new SpeechSynthesisUtterance(answer);
    utterance.lang = voice.lang;
    utterance.voice = voice;
    utterance.onend = () => setSpeaking(false);
    utterance.onerror = () => {
      setSpeaking(false);
      setMessage('Speech could not be completed.');
    };
    try {
      synthesis.speak(utterance);
      setSpeaking(true);
    } catch {
      setMessage('Speech could not be completed.');
    }
  }
  return (
    <div>
      <div className="row">
        {Recognizer && (
          <button type="button" className="button" onClick={listen}>
            {t(listening ? 'Stop microphone' : 'Speak question')}
          </button>
        )}
        {synthesis && answer && (
          <button type="button" className="button" onClick={speak}>
            {t(speaking ? 'Stop reading' : 'Read aloud')}
          </button>
        )}
      </div>
      <small>
        {t(
          Recognizer
            ? 'Your browser may send audio to its speech service.'
            : 'Speech recognition is unavailable in this browser.',
        )}
      </small>
      {!synthesis && (
        <p>
          <small>{t('Speech synthesis is unavailable in this browser.')}</small>
        </p>
      )}
      {message && <p role="status">{t(message)}</p>}
    </div>
  );
}
