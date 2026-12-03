import { courierWebhookUrl } from '@duncit/forms/schemas';
import { urlConfigs } from './url-configs';

/**
 * The vendor pages a brand partner needs while connecting ShipRocket and
 * Razorpay (Integration step) — one list, shared with the native Brand Studio.
 */
export { INTEGRATION_LINKS } from '@duncit/forms/schemas';

/** Where ShipRocket posts tracking updates: the API server's own origin (server route `/webhooks/courier-updates`). */
export const shiprocketWebhookUrl = (graphqlUrl: string = urlConfigs.graphqlUrl): string =>
  courierWebhookUrl(new URL(graphqlUrl).origin);
