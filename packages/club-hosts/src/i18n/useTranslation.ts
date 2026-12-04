import { CLUB_ADMIN_BUNDLE, createBundleTranslation } from '@duncit/app-settings';

/**
 * `clubAdmin.*` for the club hosts pages: the host surface's catalogue first
 * (server, then its own fallback), this package's bundled copy only for a key
 * the surface has never heard of — so the Partners console and mWeb show the
 * same words without either having to mount the namespace (rule 38).
 */
export const useTranslation = createBundleTranslation(CLUB_ADMIN_BUNDLE);

/** The `t` the pages and the column builder take. */
export type Translate = ReturnType<typeof useTranslation>['t'];
