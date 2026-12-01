import type { AuthUser, GraphQLContext } from '@context';
import { requireRole } from '@middleware/rbac';
import { CRM_AUDIENCE_ROLES, CRM_AUDIENCE_SEND_ROLES, readsContacts } from '../crmAudience/crmAudience.access';
import { drawsOnLeads } from './campaignAudience';
import { CAMPAIGN_CHANNELS, isSocialChannel, type CampaignChannel } from './campaign.types';
import { storeOf } from './campaignStores';

/** Email and app campaigns are the Marketing console's; WhatsApp ones are run from Communications too. */
export const CAMPAIGN_ROLES: readonly string[] = ['SUPER_ADMIN', 'CITY_ADMIN', 'MARKETING_MANAGER'];
export const WHATSAPP_CAMPAIGN_ROLES: readonly string[] = [...CAMPAIGN_ROLES, 'COMMUNICATIONS_MANAGER'];
/** An editor writes posts too; theirs wait for a manager, as on the calendar. */
export const SOCIAL_CAMPAIGN_ROLES: readonly string[] = [...CAMPAIGN_ROLES, 'MARKETING_EDITOR'];
/** How campaigns run, and what WhatsApp costs. */
export const CAMPAIGN_SETTINGS_ROLES: readonly string[] = ['SUPER_ADMIN', 'MARKETING_MANAGER'];

export function rolesFor(channel: CampaignChannel): readonly string[] {
  if (channel === 'WHATSAPP') return WHATSAPP_CAMPAIGN_ROLES;
  return isSocialChannel(channel) ? SOCIAL_CAMPAIGN_ROLES : CAMPAIGN_ROLES;
}

export const requireChannel = (ctx: GraphQLContext, channel: CampaignChannel): AuthUser => requireRole(ctx, rolesFor(channel));

/** The channels a person may see, of the ones asked for. Refused when that is none. */
export function visibleChannels(ctx: GraphQLContext, asked?: readonly CampaignChannel[] | null): CampaignChannel[] {
  const user = requireRole(ctx, [...WHATSAPP_CAMPAIGN_ROLES, ...SOCIAL_CAMPAIGN_ROLES]);
  const wanted = asked?.length ? asked : CAMPAIGN_CHANNELS;
  const visible = wanted.filter((channel) => user.roles.some((role) => rolesFor(channel).includes(role)));
  // Asked only for channels that are not theirs: the first one says so.
  if (visible.length === 0) requireChannel(ctx, wanted[0]);
  return [...visible];
}

const leadRoles = (channel: CampaignChannel): readonly string[] => (channel === 'WHATSAPP' ? CRM_AUDIENCE_SEND_ROLES : CRM_AUDIENCE_ROLES);

/** A list of CRM leads is used by the seats that work with leads, whichever channel it is for. */
export async function requireLists(ctx: GraphQLContext, channel: CampaignChannel, listIds: readonly (string | null | undefined)[]): Promise<void> {
  if (await drawsOnLeads(listIds)) requireRole(ctx, leadRoles(channel));
}

/** A stored campaign, for a seat that may act on it. */
export async function requireCampaign(ctx: GraphQLContext, channel: CampaignChannel, campaignId: string): Promise<AuthUser> {
  const user = requireChannel(ctx, channel);
  await requireLists(ctx, channel, await storeOf(channel).listIds(campaignId));
  return user;
}

/** Who a campaign was for. Leads' own rows need a seat that works with leads, even once the list is gone. */
export async function requireRecipients(ctx: GraphQLContext, channel: CampaignChannel, campaignId: string): Promise<{ masked: boolean }> {
  requireChannel(ctx, channel);
  if (await storeOf(channel).recipients?.hasLeads(campaignId)) requireRole(ctx, leadRoles(channel));
  return { masked: !readsContacts(ctx) };
}
