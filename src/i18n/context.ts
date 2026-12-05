import { createContext, useCallback, useContext } from 'react';
import type { Lang } from '../lib/format';
import { dict, type TKey } from './dict';

export type { Lang, TKey };
export type TFunction = (key: TKey, vars?: Record<string, string | number>) => string;

export const LangContext = createContext<{ lang: Lang; setLang: (lang: Lang) => void }>({
  lang: 'vi',
  setLang: () => undefined,
});

export function translate(lang: Lang, key: TKey, vars?: Record<string, string | number>): string {
  const template = dict[lang][key] ?? dict.vi[key] ?? key;
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (m, name: string) => (name in vars ? String(vars[name]) : m));
}

/** Hook dịch: `const t = useT(); t('nav.overview')`. */
export function useT(): TFunction {
  const { lang } = useContext(LangContext);
  return useCallback<TFunction>((key, vars) => translate(lang, key, vars), [lang]);
}

export function useLang(): { lang: Lang; setLang: (lang: Lang) => void } {
  return useContext(LangContext);
}

/** Câu song ngữ ngắn đặc thù của một màn hình: `tr('Tiếng Việt', 'English')`. */
export function useTr(): (vi: string, en: string) => string {
  const { lang } = useContext(LangContext);
  return useCallback((vi: string, en: string) => (lang === 'en' ? en : vi), [lang]);
}
