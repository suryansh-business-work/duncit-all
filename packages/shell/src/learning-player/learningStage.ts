import { createContext, useContext } from 'react';

/**
 * The box that goes full screen (the video, its controls and its menus). Menus,
 * tooltips and dialogs open inside it, because only what is inside the full
 * screen element can be seen once the player is full screen.
 */
export const LearningStageContext = createContext<HTMLElement | null>(null);

export const useStageContainer = () => useContext(LearningStageContext);
