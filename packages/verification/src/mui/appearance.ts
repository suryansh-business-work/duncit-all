import { createContext } from 'react';

/**
 * A surface's own card, handed down for the member web's calm look: a plain
 * card with the status at the top right. A context, not a prop on every card
 * type: the frame is the only part that reads it. A console leaves it null and
 * keeps its tinted rows.
 */
export const CardSurfaceContext = createContext<Readonly<Record<string, string>> | null>(null);

/** True on a check's own page: its card starts open, even once verified. */
export const CardOpenContext = createContext(false);
