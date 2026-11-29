import { createContext, useContext } from 'react';
import { dictionary } from './translations';
export type Locale = 'en' | 'hi' | 'kn' | 'ta';
export const languages: Record<Locale, string> = {
  en: 'English',
  hi: 'हिन्दी',
  kn: 'ಕನ್ನಡ',
  ta: 'தமிழ்',
};
export function translate(locale: Locale, label: string) {
  return locale === 'en'
    ? label
    : (dictionary[label]?.[locale === 'hi' ? 0 : locale === 'kn' ? 1 : 2] ?? label);
}
export const Language = createContext<{
  locale: Locale;
  setLocale: (locale: Locale) => void;
  t: (key: string) => string;
}>({ locale: 'en', setLocale: () => undefined, t: (key) => key });
export const useLanguage = () => useContext(Language);
