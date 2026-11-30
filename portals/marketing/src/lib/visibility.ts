/** The tab is in the background: nothing on it needs reading again until it is looked at. */
export const isTabHidden = (): boolean => document.visibilityState === 'hidden';
