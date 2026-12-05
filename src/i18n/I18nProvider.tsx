import { useCallback, useMemo, useState, type ReactNode } from 'react';
import type { Lang } from '../lib/format';
import { readStored, writeStored } from '../lib/storage';
import { LangContext } from './context';

const KEY = 'doto.lang';

function initialLang(): Lang {
  const stored = readStored<string>(KEY, '');
  if (stored === 'vi' || stored === 'en') return stored;
  return 'vi';
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(() => {
    const l = initialLang();
    document.documentElement.lang = l;
    return l;
  });
  const setLang = useCallback((next: Lang) => {
    writeStored(KEY, next);
    document.documentElement.lang = next;
    setLangState(next);
  }, []);
  const value = useMemo(() => ({ lang, setLang }), [lang, setLang]);
  return <LangContext.Provider value={value}>{children}</LangContext.Provider>;
}
