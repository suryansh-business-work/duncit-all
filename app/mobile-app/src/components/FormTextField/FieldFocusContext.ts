import { createContext } from 'react';

/** The name of the field a form wants focused as it appears — the one a refused
 * submit is about, inside the sheet it opened for it. */
export const FieldFocusContext = createContext<string | null>(null);
