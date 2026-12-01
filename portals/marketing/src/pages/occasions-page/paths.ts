/** Marketing › Occasions › App Occasions: the festive looks the Duncit apps wear. */
export const APP_OCCASIONS_PATH = '/occasions/app';

const THEMES = `${APP_OCCASIONS_PATH}/themes`;

export const NEW_APP_THEME_PATH = `${THEMES}/new`;

/** One look in its editor. */
export const appThemePath = (key: string): string => `${THEMES}/${encodeURIComponent(key)}`;
