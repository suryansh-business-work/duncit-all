import { SHELL_BUNDLE, SUPPORT_BUNDLE, createBundleTranslation } from '@duncit/app-settings';

/**
 * `support.tutorials.*` (and the `shell.common.*` buttons) for the Learning
 * editor: the host console's catalogue first (server, then its own fallback),
 * this package's bundled copy only for a key the console never mounted — so
 * the Website console shows the Support console's words without loading the
 * Support namespace itself (rule 38).
 */
export const useTutorialTranslation = createBundleTranslation({ ...SHELL_BUNDLE, ...SUPPORT_BUNDLE });

/** The `t` the schema factory takes. */
export type TutorialTranslate = ReturnType<typeof useTutorialTranslation>['t'];
