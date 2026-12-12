import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useApp } from './AppContext';
import {
  APP_LANGUAGES,
  getLanguageOption,
  resolveLanguageCode,
  translate,
  type AppLanguageCode,
  type AppLanguageOption,
  type TranslationKey,
} from '../utilities/i18n';

const STORAGE_KEY = 'matinixx_ui_language';

interface LanguageContextValue {
  language: AppLanguageCode;
  languageOption: AppLanguageOption;
  languages: ReadonlyArray<AppLanguageOption>;
  setLanguage: (code: AppLanguageCode, notify?: boolean) => void;
  t: (key: TranslationKey) => string;
  switcherOpen: boolean;
  openSwitcher: () => void;
  closeSwitcher: () => void;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

function loadInitialLanguage(): AppLanguageCode {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (stored) return resolveLanguageCode(stored);
  } catch {
    // Ignore storage restriction
  }
  return 'en';
}

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const { updatePreferences, pushToast } = useApp();
  const [language, setLanguageState] = useState<AppLanguageCode>(loadInitialLanguage);
  const [switcherOpen, setSwitcherOpen] = useState(false);

  const languageOption = useMemo(() => getLanguageOption(language), [language]);

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  const setLanguage = useCallback(
    (code: AppLanguageCode, notify = true) => {
      const resolved = resolveLanguageCode(code);
      const opt = getLanguageOption(resolved);
      setLanguageState(resolved);
      try {
        window.localStorage.setItem(STORAGE_KEY, resolved);
      } catch {
        // Ignore storage error
      }
      // Sync viewer's preferred catalog & subtitle language seamlessly
      void updatePreferences({ preferredLanguage: opt.catalogLanguage }).catch(() => {});
      if (notify) {
        pushToast(`${translate(resolved, 'lang.switchedToast')} ${opt.nativeLabel} (${opt.label})`, 'success');
      }
    },
    [updatePreferences, pushToast]
  );

  const t = useCallback((key: TranslationKey) => translate(language, key), [language]);

  const value = useMemo<LanguageContextValue>(
    () => ({
      language,
      languageOption,
      languages: APP_LANGUAGES,
      setLanguage,
      t,
      switcherOpen,
      openSwitcher: () => setSwitcherOpen(true),
      closeSwitcher: () => setSwitcherOpen(false),
    }),
    [language, languageOption, setLanguage, t, switcherOpen]
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    throw new Error('useLanguage must be used within LanguageProvider');
  }
  return ctx;
}
