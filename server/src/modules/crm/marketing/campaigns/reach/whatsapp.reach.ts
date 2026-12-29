import { agreedAddresses } from '@modules/content/marketingConsent/agreedAddresses';
import { WaPreferenceModel } from '@modules/platform/whatsapp/waPreference.model';
import { WaMessageLogModel } from '@modules/platform/whatsapp/waMessageLog.model';
import { WaUserLeadModel } from '@modules/crm/whatsapp/whatsapp.model';
import { isWhatsappDestination } from '@utils/phone';
import { WaCampaignRecipientModel } from '../../waCampaignRecipient.model';
import { asAccount, CAMPAIGN_VARIABLES, fillParams } from '../../waCampaign.recipients';
import { NOBODY_BY_HAND, standing, type ByHand } from '../campaignByHand';
import type { CampaignPerson, IsExcluded } from '../campaignPeople';
import { campaignSettings } from '../campaignSettings.service';
import { DAY_MS, type SkipReason } from '../campaign.types';
import { askInChunks, heldBy, skipped, type Planned, type ReachPlan, type Skipped } from './reach.types';

export interface WhatsappReachOptions {
  isExcluded: IsExcluded;
  byHand?: ByHand;
  /** The template's variables, as the campaign fills them; somebody with nothing to fill one with is left out. */
  params?: readonly string[];
  /** People with no name on record get it too, filed under their number. */
  includeUnnamed?: boolean;
  /** Marketing messages one number may get in a week; 0 is no limit. */
  cap: number;
  /** Numbers an earlier run of a repeating campaign reached. */
  seen?: ReadonlySet<string>;
}

/** What the template's variables read of a person. */
export const variablesOf = (person: CampaignPerson) => asAccount({ ...person, record_name: person.name });

/** This person's values for the template's variables; null when one of them would be empty. */
export function paramsFor(person: CampaignPerson, raw: readonly string[]): string[] | null {
  const filled = fillParams([...raw], variablesOf(person));
  return filled.missingReason ? null : filled.params;
}

function numberProblem(person: CampaignPerson): SkipReason | null {
  if (!person.active) return 'ACCOUNT_INACTIVE';
  if (!person.has_number) return 'NO_NUMBER';
  return !person.whatsapp || !isWhatsappDestination(person.whatsapp) ? 'INVALID_NUMBER' : null;
}

/** Why this person is left out, going by what is on their record. */
function recordProblem(person: CampaignPerson, { isExcluded, includeUnnamed }: WhatsappReachOptions, { isRemoved, isForced }: ByHand): SkipReason | null {
  if (isRemoved(person)) return 'REMOVED';
  const { consent } = person;
  // AiSensy files every message under a name. Where the campaign says so, whoever has none is filed under their number.
  const named = includeUnnamed || person.whatsapp_name || person.name;
  const reasons = [
    isExcluded(person) && 'EXCLUDED',
    numberProblem(person),
    consent?.number_status === 'NOT_ON_WHATSAPP' && 'NOT_ON_WHATSAPP',
    Boolean(consent?.do_not_campaign || consent?.opted_out_at) && 'DO_NOT_CAMPAIGN',
    !named && 'NO_NAME',
  ] as const;
  return standing(reasons, isForced(person));
}

async function optedOut(numbers: readonly string[]): Promise<Set<string>> {
  const rows = await askInChunks(numbers, (chunk) =>
    WaPreferenceModel.find({ destination: { $in: chunk }, opted_out: 'marketing' }).select('destination').lean<{ destination: string }[]>()
  );
  return new Set(rows.map((row) => row.destination));
}

/** Numbers the CRM flagged "do not campaign", or whose owner asked to stop. */
export async function stoppedNumbers(numbers: readonly string[]): Promise<Set<string>> {
  const rows = await askInChunks(numbers, (chunk) =>
    WaUserLeadModel.find({ connection_key: 'default', phone: { $in: chunk }, $or: [{ do_not_campaign: true }, { opted_out_at: { $ne: null } }] })
      .select('phone')
      .lean<{ phone: string }[]>()
  );
  return new Set(rows.map((row) => row.phone));
}

/** Numbers that already had this week's marketing messages, campaigns and automatic ones together. */
async function capped(numbers: readonly string[], cap: number): Promise<Set<string>> {
  if (cap <= 0) return new Set();
  const since = new Date(Date.now() - 7 * DAY_MS);
  const group = [{ $group: { _id: '$destination', sent: { $sum: 1 } } }];
  const [campaigns, automatic] = await Promise.all([
    askInChunks(numbers, (chunk) =>
      WaCampaignRecipientModel.aggregate<{ _id: string; sent: number }>([
        { $match: { destination: { $in: chunk }, status: 'SENT', created_at: { $gte: since } } },
        ...group,
      ]).exec()
    ),
    askInChunks(numbers, (chunk) =>
      WaMessageLogModel.aggregate<{ _id: string; sent: number }>([
        { $match: { destination: { $in: chunk }, category: 'marketing', status: 'SENT', created_at: { $gte: since } } },
        ...group,
      ]).exec()
    ),
  ]);
  const sent = new Map<string, number>();
  for (const row of [...campaigns, ...automatic]) sent.set(row._id, (sent.get(row._id) ?? 0) + row.sent);
  return new Set([...sent].filter(([, count]) => count >= cap).map(([number]) => number));
}

/** Who a WhatsApp campaign to these people reaches: one message per number. */
export async function whatsappPlan(people: readonly CampaignPerson[], options: WhatsappReachOptions): Promise<ReachPlan> {
  const byHand = options.byHand ?? NOBODY_BY_HAND;
  const held = heldBy(people, byHand.isRemoved, (person) => person.whatsapp);
  const skip: Skipped[] = [];
  const wanted = new Map<string, Planned>();
  for (const person of people) {
    const problem = recordProblem(person, options, byHand);
    const planned = { person, address: person.whatsapp, name: person.whatsapp_name || person.name };
    if (problem) skip.push({ ...planned, reason: problem });
    else if (wanted.has(person.whatsapp) || held.has(person.whatsapp)) skip.push({ ...planned, reason: 'DUPLICATE' });
    else wanted.set(person.whatsapp, planned);
  }
  const numbers = [...wanted.keys()];
  const { require_consent } = await campaignSettings();
  const [out, stopped, over, agreed] = await Promise.all([
    optedOut(numbers),
    stoppedNumbers(numbers),
    capped(numbers, options.cap),
    require_consent ? agreedAddresses('WHATSAPP', numbers) : null,
  ]);
  const leftOut = ({ person, address }: Planned): SkipReason | null => {
    const reasons = [
      out.has(address) && 'OPTED_OUT',
      stopped.has(address) && 'DO_NOT_CAMPAIGN',
      agreed && !agreed.has(address) && 'NO_CONSENT',
      options.seen?.has(address) && 'EARLIER_RUN',
      over.has(address) && 'WEEKLY_CAP',
      options.params && !paramsFor(person, options.params) && 'MISSING_VARIABLE',
    ] as const;
    return standing(reasons, byHand.isForced(person));
  };
  const send: Planned[] = [];
  for (const planned of wanted.values()) {
    const reason = leftOut(planned);
    if (reason) skip.push(skipped(planned.person, reason, planned.address, planned.name));
    else send.push(planned);
  }
  return { send, skip };
}

/** What is known of the people a campaign reaches, for whoever writes to them. */
export interface WhatsappDetails {
  named: number;
  unnamed: number;
  /** How many get a fallback for something they have nothing for. */
  fallbacks: number;
  /** How many have each variable, of the people reached and those only an empty variable leaves out. */
  variables: { name: string; count: number }[];
}

export function whatsappDetails({ send, skip }: ReachPlan, params: readonly string[]): WhatsappDetails {
  const named = send.filter(({ name }) => name).length;
  const writable = [...send, ...skip.filter(({ reason }) => reason === 'MISSING_VARIABLE')].map(({ person }) => variablesOf(person));
  return {
    named,
    unnamed: send.length - named,
    fallbacks: send.filter(({ person }) => fillParams([...params], variablesOf(person)).fellBack).length,
    variables: CAMPAIGN_VARIABLES.map(({ name, value }) => ({ name, count: writable.filter((account) => value(account)).length })),
  };
}
