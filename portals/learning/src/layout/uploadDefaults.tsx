import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { UploadDefaults } from '../pages/uploads';

interface UploadDefaultsRegistry {
  defaults: UploadDefaults;
  register: (defaults: UploadDefaults) => void;
}

const NO_DEFAULTS: UploadDefaults = {};

// Outside the shell (a page on its own) there is nobody to tell, so telling is a no-op.
const Registry = createContext<UploadDefaultsRegistry>({ defaults: NO_DEFAULTS, register: () => undefined });

/** Holds which console and playlist the open page shows, for the header's "Add upload" button to start from. */
export function UploadDefaultsProvider({ children }: Readonly<{ children: ReactNode }>) {
  const [defaults, register] = useState<UploadDefaults>(NO_DEFAULTS);
  const value = useMemo(() => ({ defaults, register }), [defaults]);
  return <Registry.Provider value={value}>{children}</Registry.Provider>;
}

/** What the open page said it shows: `{}` on pages that are not about one console. */
export const useUploadDefaults = (): UploadDefaults => useContext(Registry).defaults;

/**
 * A page tells the shell which console and playlist it shows, so "Add upload"
 * opens already filed there. Forgotten again when the page goes away.
 */
export function useRegisterUploadDefaults(portal?: string | null, playlist?: string | null): void {
  const { register } = useContext(Registry);
  useEffect(() => {
    register({ ...(portal ? { portal } : {}), ...(playlist ? { playlist } : {}) });
    return () => register(NO_DEFAULTS);
  }, [portal, playlist, register]);
}
