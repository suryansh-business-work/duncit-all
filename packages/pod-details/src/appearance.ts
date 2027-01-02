import { createContext } from 'react';

/** `console` is the portals' card with its header row; `member` is the mWeb
 * look, a small capital label over a plain card (the native twin's). */
export type PodDetailsAppearance = 'console' | 'member';

export const PodDetailsAppearanceContext = createContext<PodDetailsAppearance>('console');
