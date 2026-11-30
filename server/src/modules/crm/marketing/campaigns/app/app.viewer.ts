import type { GraphQLContext } from '@context';
import { platformFromRequest } from '@modules/access/user/user.activity';
import { CAMPAIGN_DEVICES, type CampaignDevice } from '../campaign.types';

/** A member, on the device they are using now. */
export interface Viewer {
  user_id: string;
  device: CampaignDevice | null;
}

/**
 * The device a request came from. The server tells it from the request, so an
 * older app is told apart too. Null for a caller that is none of the apps.
 */
export const deviceOf = ({ req }: Pick<GraphQLContext, 'req'>): CampaignDevice | null => (req?.headers ? platformFromRequest(req) : null);

/** Whether a campaign is for this device. A caller that does not say what it is on counts only when every device was chosen. */
export const isFor = (devices: readonly CampaignDevice[], device: CampaignDevice | null): boolean =>
  device ? devices.includes(device) : CAMPAIGN_DEVICES.every((one) => devices.includes(one));
