import React, { createContext, useContext, useMemo } from 'react';
import { DEFAULT_LOCALE, translate } from './translations';
import type { I18nKey, StudioLocale } from './types';

interface I18nContextValue {
  locale: StudioLocale;
  setLocale: (locale: StudioLocale) => void;
  t: (key: I18nKey, vars?: Record<string, string | number>) => string;
}

const I18nContext = createContext<I18nContextValue>({
  locale: DEFAULT_LOCALE,
  setLocale: () => {},
  t: (key, vars) => translate(key, DEFAULT_LOCALE, vars),
});

export const I18nProvider: React.FC<{
  locale: StudioLocale;
  onChangeLocale: (locale: StudioLocale) => void;
  children: React.ReactNode;
}> = ({ locale, onChangeLocale, children }) => {
  const value = useMemo<I18nContextValue>(
    () => ({
      locale,
      setLocale: onChangeLocale,
      t: (key, vars) => translate(key, locale, vars),
    }),
    [locale, onChangeLocale],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
};

export function useI18n(): I18nContextValue {
  return useContext(I18nContext);
}
