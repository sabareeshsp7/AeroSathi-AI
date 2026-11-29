import { useEffect, useState, type ReactNode } from 'react';
import { Language, languages, useLanguage, translate, type Locale } from './locale-core';
export function LanguageProvider({ children }: { children: ReactNode }) {
  const [locale, setLocale] = useState<Locale>(() => {
    try {
      const stored = localStorage.getItem('aerosathi.language');
      if (stored === 'hi' || stored === 'kn' || stored === 'ta') return stored;
    } catch {
      /* Storage can be disabled. */
    }
    return 'en';
  });
  useEffect(() => {
    document.documentElement.lang = locale;
    try {
      localStorage.setItem('aerosathi.language', locale);
    } catch {
      /* Keep the in-memory selection. */
    }
  }, [locale]);
  return (
    <Language.Provider value={{ locale, setLocale, t: (key) => translate(locale, key) }}>
      {children}
    </Language.Provider>
  );
}

export function LanguagePicker() {
  const { locale, setLocale, t } = useLanguage();
  return (
    <label className="language-picker">
      {t('Language')}
      <select value={locale} onChange={(event) => setLocale(event.target.value as Locale)}>
        {Object.entries(languages).map(([key, name]) => (
          <option key={key} value={key} lang={key}>
            {name}
          </option>
        ))}
      </select>
    </label>
  );
}
