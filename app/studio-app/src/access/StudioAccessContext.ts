import { createContext, useContext } from 'react';

/** Asks the studio app's access gate to look again — after an application, say. */
export const StudioAccessContext = createContext<() => void>(() => undefined);

export const useRecheckStudioAccess = () => useContext(StudioAccessContext);
