import type { Translator } from '@duncit/app-settings';
import type { OfferAudience } from './queries';

const AUDIENCE_KEYS: Record<OfferAudience, string> = {
  ALL: 'loyalty.offerNotifications.audienceAll',
  CITY: 'loyalty.offerNotifications.audienceCity',
  MEMBERS: 'loyalty.offerNotifications.audienceMembers',
};

export const audienceLabel = (audience: OfferAudience, t: Translator['t']) => t(AUDIENCE_KEYS[audience]);

export const audienceOptions = (t: Translator['t']) =>
  (Object.keys(AUDIENCE_KEYS) as OfferAudience[]).map((value) => ({ value, label: audienceLabel(value, t) }));
