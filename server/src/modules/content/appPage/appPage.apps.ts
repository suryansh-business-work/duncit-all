import { STUDIO_APP_LIST } from '@modules/platform/appBuild/appRegistry';

/**
 * The apps duncit.com/apps has a page for: the member app, then the studio
 * apps in the registry's order. Learnings are tagged with these ids, and an
 * app page, its promo video and its captions are keyed by them.
 */
export const APP_PAGE_APP_IDS: readonly string[] = ['duncit', ...STUDIO_APP_LIST.map((definition) => definition.studio)];

export const isAppPageAppId = (id: string): boolean => APP_PAGE_APP_IDS.includes(id);
