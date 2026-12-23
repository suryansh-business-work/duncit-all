import type { VenuePlanKey, VenuePlanRequestStatus } from '@duncit/gql-types';
import type { useTranslation } from '@duncit/shell';

type Translate = ReturnType<typeof useTranslation>['t'];

/** The follow-up states, in the order the team moves a request through them. Mirrors `VenuePlanRequestStatus`. */
export const PLAN_REQUEST_STATUSES = ['NEW', 'CONTACTED', 'CONVERTED', 'NOT_INTERESTED'] as const satisfies readonly VenuePlanRequestStatus[];

/** The plans a visitor can ask to buy: the Free plan needs no purchase, so the server never stores it. */
export const REQUESTABLE_PLANS = ['BASIC', 'SMART', 'AI_SMART_PLUS'] as const satisfies readonly VenuePlanKey[];

/** Each status in the team's words. */
export const planRequestStatusLabels = (t: Translate): Record<VenuePlanRequestStatus, string> => ({
  NEW: t('venuePlanRequests.console.statuses.NEW'),
  CONTACTED: t('venuePlanRequests.console.statuses.CONTACTED'),
  CONVERTED: t('venuePlanRequests.console.statuses.CONVERTED'),
  NOT_INTERESTED: t('venuePlanRequests.console.statuses.NOT_INTERESTED'),
});

/** Each plan by the name the website and the Plans page give it. */
export const planNameLabels = (t: Translate): Record<VenuePlanKey, string> => ({
  FREE: t('venuePlans.plans.FREE.name'),
  BASIC: t('venuePlans.plans.BASIC.name'),
  SMART: t('venuePlans.plans.SMART.name'),
  AI_SMART_PLUS: t('venuePlans.plans.AI_SMART_PLUS.name'),
});
