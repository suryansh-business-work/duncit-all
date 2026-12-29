import { GraphQLError } from 'graphql';
import { agreedAddresses } from '@modules/content/marketingConsent/agreedAddresses';
import { AudienceListModel } from '../audienceList.model';
import { marketingWeeklyCap } from '../waMarketingCap';
import { foundCounts } from '../contactMap/contactMap.people';
import type { FoundSource } from '../contactMap/contactMap.types';
import type { ManualContact } from '../waCampaign.recipients';
import { cleanAudience, handPickedOf, type AudienceInput } from './campaignAudience';
import { byHandOf, type ByHand } from './campaignByHand';
import { exclusionOf, peopleOf, type CampaignAudience, type CampaignPerson, type IsExcluded } from './campaignPeople';
import { campaignSettings } from './campaignSettings.service';
import { CAMPAIGN_AUDIENCE_KINDS, CAMPAIGN_DEVICES, isAppChannel, type CampaignChannel, type CampaignDevice, type SkipReason } from './campaign.types';
import { appPlan } from './reach/app.reach';
import { emailPlan } from './reach/email.reach';
import { skipCounts, type ReachPlan } from './reach/reach.types';
import { whatsappDetails, whatsappPlan, type WhatsappDetails } from './reach/whatsapp.reach';

/**
 * What a channel makes of an audience before anything is sent: how many it can
 * reach, how many it leaves out and why. The very plan a send is made from, so
 * what is said here is what happens.
 */

export interface CheckInput {
  channel: CampaignChannel;
  audience: AudienceInput & { people?: string[] | null; numbers?: ManualContact[] | null };
  devices?: CampaignDevice[] | null;
  template_params?: string[] | null;
  include_unnamed?: boolean | null;
  campaign_id?: string | null;
}

export interface AudienceCheck extends WhatsappDetails {
  list_id: string | null;
  list_name: string;
  list_kind: string | null;
  list_mode: string | null;
  total: number;
  reachable: number;
  consented: number;
  without_consent: number;
  /** Of whoever is reached, the people put back by hand. */
  forced: number;
  skips: { reason: SkipReason; count: number }[];
  found: { source: FoundSource; count: number }[];
  accounts: number;
  no_account: number;
  push: { device: CampaignDevice; count: number }[];
  without_push: number;
  checked_at: string;
}

const NO_DETAILS: WhatsappDetails = { named: 0, unnamed: 0, fallbacks: 0, variables: [] };
const NO_APP = { accounts: 0, no_account: 0, push: [] as AudienceCheck['push'], without_push: 0 };

/** Who is left out of an audience, by its lists and by hand. */
interface Left {
  isExcluded: IsExcluded;
  byHand: ByHand;
}

async function appCheck(people: readonly CampaignPerson[], left: Left, devices: readonly CampaignDevice[]) {
  const reach = await appPlan(people, { ...left, devices });
  const { accounts, no_account, push, without_push } = reach;
  return { plan: reach as ReachPlan, details: NO_DETAILS, app: { accounts, no_account, push: devices.map((device) => ({ device, count: push[device] })), without_push } };
}

async function planFor(input: CheckInput, people: readonly CampaignPerson[], left: Left) {
  if (input.channel === 'EMAIL') {
    const settings = await campaignSettings();
    return { plan: await emailPlan(people, { ...left, settings, campaign_id: input.campaign_id ?? undefined }), details: NO_DETAILS, app: NO_APP };
  }
  if (input.channel === 'WHATSAPP') {
    const cap = await marketingWeeklyCap();
    const params = input.template_params ?? undefined;
    const plan = await whatsappPlan(people, { ...left, cap, params, includeUnnamed: input.include_unnamed ?? false });
    return { plan, details: whatsappDetails(plan, params ?? []), app: NO_APP };
  }
  const devices = CAMPAIGN_DEVICES.filter((device) => (input.devices?.length ? input.devices.includes(device) : true));
  return appCheck(people, left, devices);
}

/** What a channel makes of everybody in an audience. */
export async function planAudience(input: CheckInput) {
  if (input.channel !== 'EMAIL' && input.channel !== 'WHATSAPP' && !isAppChannel(input.channel)) {
    throw new GraphQLError('A social post goes to the account’s followers: there is no audience to check', { extensions: { code: 'BAD_USER_INPUT' } });
  }
  const clean = cleanAudience(input.audience, CAMPAIGN_AUDIENCE_KINDS);
  const audience: CampaignAudience = { ...clean, people: input.audience.people, numbers: input.audience.numbers };
  const [people, isExcluded] = await Promise.all([peopleOf(audience), exclusionOf(clean.exclude_list_ids)]);
  const byHand = byHandOf(handPickedOf(clean));
  return { clean, people, byHand, ...(await planFor(input, people, { isExcluded, byHand })) };
}

/** Of those a message would reach, how many have said yes. Only email and WhatsApp write to an address. */
async function consentCounts(channel: CampaignChannel, send: ReachPlan['send']) {
  if (channel !== 'EMAIL' && channel !== 'WHATSAPP') return { consented: 0, without_consent: 0 };
  const agreed = await agreedAddresses(channel, send.map((planned) => planned.address));
  const consented = send.filter((planned) => agreed.has(planned.address)).length;
  return { consented, without_consent: send.length - consented };
}

export async function checkAudience(input: CheckInput): Promise<AudienceCheck> {
  const { clean, people, byHand, plan, details, app } = await planAudience(input);
  const list = clean.list_id ? await AudienceListModel.findById(clean.list_id).select('name kind mode').lean<{ name: string; kind?: string; mode?: string }>() : null;
  return {
    list_id: clean.list_id,
    list_name: list?.name ?? '',
    list_kind: list ? (list.kind ?? 'IN_APP') : null,
    list_mode: list ? (list.mode ?? 'LIVE') : null,
    total: people.length,
    reachable: plan.send.length,
    ...(await consentCounts(input.channel, plan.send)),
    forced: plan.send.filter(({ person }) => byHand.isForced(person)).length,
    skips: skipCounts(plan.skip),
    found: foundCounts(plan.send),
    ...app,
    ...details,
    checked_at: new Date().toISOString(),
  };
}
