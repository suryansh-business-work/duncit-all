/**
 * Ads domain vocabulary shared by the Ads portal, the shared Ad Request form and
 * the brand pages' "Run ad" flow. The words and prices themselves live in
 * `@duncit/forms/schemas`, where the phone apps read them too; only what is
 * MUI's (the chip colours) is here.
 */
import type { StatusColorMap } from '@duncit/ui';

export {
  AD_MEDIA_TYPE_VALUES,
  AD_POSITION_VALUES,
  AD_PRICING_KEY_BY_POSITION,
  AD_STATUS_VALUES,
  adDurationWindow,
  adMediaTypeOptions,
  adPositionLabel,
  adPositionOptions,
  adStatusOptions,
  adTypeLabel,
  formatAdCost,
  type AdMediaType,
  type AdPosition,
  type AdPricing,
  type AdPricingRateKey,
  type AdRequestStatus,
} from '@duncit/forms/schemas';

export const AD_STATUS_COLORS: StatusColorMap = {
  PENDING: 'warning',
  APPROVED: 'info',
  LIVE: 'success',
  REJECTED: 'error',
  EXPIRED: 'default',
};
