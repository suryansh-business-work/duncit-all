import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';
import type { PartnerStudioMode } from '@duncit/utils';
import type { StudioMode } from './studio-mode';

interface StudioModeContextValue {
  mode: StudioMode;
  /** The partner studio opened last, kept while back in User mode. */
  lastStudio: PartnerStudioMode | null;
  setMode: (mode: StudioMode) => void;
}

const StudioModeContext = createContext<StudioModeContextValue>({
  mode: 'USER',
  lastStudio: null,
  setMode: () => undefined,
});

const STORAGE_KEY = 'mweb_studio_mode';
const LAST_KEY = 'mweb_studio_last';
// Every mode in StudioMode belongs here: one left out is silently dropped on
// reload, which used to land a Club Admin back in User mode after a refresh.
const VALID = new Set<StudioMode>(['USER', 'HOST', 'VENUE', 'ECOMM', 'CLUB']);

const read = (key: string): StudioMode => {
  if (globalThis.window === undefined) return 'USER';
  const saved = localStorage.getItem(key) as StudioMode | null;
  return saved && VALID.has(saved) ? saved : 'USER';
};

export function StudioModeProvider({ children }: Readonly<{ children: ReactNode }>) {
  const [mode, setMode] = useState<StudioMode>(() => read(STORAGE_KEY));
  const [last, setLast] = useState<StudioMode>(() => read(LAST_KEY));

  const value = useMemo<StudioModeContextValue>(
    () => ({
      mode,
      lastStudio: last === 'USER' ? null : last,
      setMode: (next) => {
        localStorage.setItem(STORAGE_KEY, next);
        setMode(next);
        if (next === 'USER') return;
        localStorage.setItem(LAST_KEY, next);
        setLast(next);
      },
    }),
    [mode, last]
  );

  return <StudioModeContext.Provider value={value}>{children}</StudioModeContext.Provider>;
}

export const useStudioMode = () => useContext(StudioModeContext);
