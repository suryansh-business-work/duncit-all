import { AI_BUNDLE, SHELL_BUNDLE, createBundleTranslation } from '@duncit/app-settings';

/**
 * Translate inside the builder. Its copy lives under `ai.automation.*` (plus the
 * shared `shell.common.*` action words), layered UNDER the host console's: the
 * Agents portal does not ship the AI bundle, so without the layering a key the
 * server has not sent yet would render raw. A translation the server sends still
 * wins over the copy shipped here.
 */
export const useTranslation = createBundleTranslation({ ...AI_BUNDLE, ...SHELL_BUNDLE });

/** The `t` every component in this package receives. */
export type Translate = ReturnType<typeof useTranslation>['t'];
