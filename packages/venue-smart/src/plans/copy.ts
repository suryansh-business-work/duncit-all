import { createBundleTranslation, VENUE_PLANS_BUNDLE } from '@duncit/app-settings';

/** The plans' words: the server's copy first, this bundle for a key it has not sent yet. */
export const usePlanCopy = createBundleTranslation({ ...VENUE_PLANS_BUNDLE });

export type PlanT = ReturnType<typeof usePlanCopy>['t'];
