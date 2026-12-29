import { INVALID_NUMBER_REASON } from '@modules/platform/aisensy/aisensy.gateway';
import { aisensyService } from '@modules/platform/aisensy/aisensy.service';
import { listCampaigns } from '@modules/platform/aisensy/aisensy.project';
import { logs } from '@observability/log';
import { foundOnRow, withFoundContacts } from '../../contactMap/contactMap.people';
import { AUDIENCE_LEAD_TYPES, type AudienceLeadType } from '../../crmAudience/crmAudience.types';
import { crmAudienceService } from '../../crmAudience/crmAudience.service';
import { WaCampaignModel, type WaCampaignAudience, type WaCampaignDoc } from '../../waCampaign.model';
import { WaCampaignRecipientModel, type WaCampaignRecipientDoc } from '../../waCampaignRecipient.model';
import { asAccount, fillParams } from '../../waCampaign.recipients';
import { scheduleNextInSeries, seriesSeen, SERIES_SEEN_REASON } from '../../waCampaign.series';
import { resolveCampaign } from '../../waCampaign.template';
import { CAPPED_REASON, marketingWeeklyCap } from '../../waMarketingCap';
import { byHandOf } from '../campaignByHand';
import { asEngine, INTERRUPTED, refreshCounts, type Delivery, type Gate } from '../campaignEngine';
import { accountsByIds, exclusionOf, leadsAsPeople, peopleOf, type CampaignAudience, type CampaignPerson } from '../campaignPeople';
import { campaignSettings } from '../campaignSettings.service';
import { CAMPAIGN_ENGINE, MINUTE_MS, type CampaignAudienceKind, type SkipReason } from '../campaign.types';
import type { Planned, ReachPlan } from '../reach/reach.types';
import { variablesOf, whatsappPlan } from '../reach/whatsapp.reach';
import { linkTable, personalButtons, personalParams } from './whatsapp.links';
import { estimateCost } from './whatsapp.wallet';

/**
 * A WhatsApp campaign through AiSensy: one template message per number, with the
 * person's own variables and their own links, paid for out of the AiSensy
 * wallet — which is looked at before it starts and while it goes on.
 */

/** A stored audience, as the campaign screens name it. */
export const KIND: Readonly<Record<WaCampaignAudience, CampaignAudienceKind>> = {
  ALL_USERS: 'ALL_USERS',
  AUDIENCE_LIST: 'LIST',
  SPECIFIC_USERS: 'PEOPLE',
  MANUAL_NUMBERS: 'NUMBERS',
};

type AimedAt = Pick<WaCampaignDoc, 'audience' | 'audience_list_id' | 'user_ids' | 'contacts'>;

export const audienceOf = (doc: AimedAt): CampaignAudience => ({
  kind: KIND[doc.audience],
  list_id: doc.audience_list_id ? String(doc.audience_list_id) : null,
  people: doc.user_ids.map(String),
  numbers: doc.contacts,
});

async function planFor(doc: WaCampaignDoc, people: readonly CampaignPerson[]): Promise<ReachPlan> {
  const [isExcluded, cap, seen] = await Promise.all([exclusionOf(doc.exclude_list_ids.map(String)), marketingWeeklyCap(), seriesSeen(doc)]);
  return whatsappPlan(people, { isExcluded, byHand: byHandOf(doc), cap, seen, params: doc.template_params, includeUnnamed: doc.include_unnamed });
}

/** Who a campaign reaches right now. */
export const planWhatsapp = async (doc: WaCampaignDoc): Promise<ReachPlan> => planFor(doc, await peopleOf(audienceOf(doc)));

/** Why somebody was left out, in the words the WhatsApp screens and logs have always used. */
const REASON: Readonly<Partial<Record<SkipReason, string>>> = {
  NO_NUMBER: 'No WhatsApp number with a country code',
  INVALID_NUMBER: INVALID_NUMBER_REASON,
  NOT_ON_WHATSAPP: 'This number is not on WhatsApp',
  NO_CONSENT: 'Has not said yes to marketing',
  NO_NAME: 'No name on the account',
  DUPLICATE: 'Somebody else in this audience has the same number',
  OPTED_OUT: 'Recipient opted out of marketing WhatsApp',
  DO_NOT_CAMPAIGN: 'Flagged do not include in campaigns in the CRM',
  WEEKLY_CAP: CAPPED_REASON,
  EARLIER_RUN: SERIES_SEEN_REASON,
  ACCOUNT_INACTIVE: 'The account is not active',
  EXCLUDED: 'In a list this campaign leaves out',
  REMOVED: 'Taken out of this campaign by hand',
  CANCELLED: 'The campaign was cancelled before their turn',
};

/** The reason a person's row keeps; a missing variable says which one it was. */
export const reasonText = (code: SkipReason, doc: Pick<WaCampaignDoc, 'template_params'>, person: CampaignPerson): string =>
  code === 'MISSING_VARIABLE' ? (fillParams(doc.template_params, variablesOf(person)).missingReason ?? '') : (REASON[code] ?? '');

const leadType = (type: string): AudienceLeadType | null => AUDIENCE_LEAD_TYPES.find((one) => one === type) ?? null;

const isSkipped = (planned: Planned): planned is Planned & { reason: SkipReason } => 'reason' in planned;

function toRow(doc: WaCampaignDoc, planned: Planned): Record<string, unknown> {
  const { person, address, name } = planned;
  const lead_type = leadType(person.type);
  return {
    user_id: person.type === 'USER' ? person.id : null,
    lead_type,
    lead_id: lead_type ? person.id : null,
    person_type: person.type,
    person_id: person.id,
    name,
    first_name: person.first_name,
    last_name: person.last_name,
    city: person.city,
    state: person.state,
    area: person.area,
    record_name: person.name,
    destination: address,
    ...foundOnRow(planned),
    attempts: 0,
    reason: isSkipped(planned) ? reasonText(planned.reason, doc, person) : '',
  };
}

/** The AiSensy campaign's own id, by its name; '' when the Project API cannot be read. */
async function aisensyId(name: string): Promise<string> {
  try {
    return (await listCampaigns()).find((campaign) => campaign.name === name)?.id ?? '';
  } catch (error) {
    logs.server.warn('campaigns', 'aisensyId', { error, wa_campaign_name: name });
    return '';
  }
}

/** Settle what every message shares: its links, AiSensy's id for it, and what the wallet held. */
async function beforeFirst(doc: WaCampaignDoc): Promise<void> {
  const [resolved, aisensy_campaign_id, estimate] = await Promise.all([
    resolveCampaign(doc.wa_campaign_name),
    aisensyId(doc.wa_campaign_name),
    estimateCost(doc.recipient_count, doc.template_category, true),
  ]);
  await WaCampaignModel.updateOne(
    { _id: doc._id },
    {
      $set: {
        tracked_links: linkTable(doc.template_params, doc.buttons, resolved.template),
        aisensy_campaign_id,
        // A later run of a repeating campaign is paid for at today's price, not the first run's.
        ...(doc.series_id && resolved.known ? { template_category: resolved.template_category, msg_rate: resolved.msg_rate } : {}),
        wallet_before: estimate.wallet.configured && !estimate.wallet.error ? estimate.wallet.balance : null,
      },
    }
  );
}

/** How often a campaign that is going out looks at the wallet again. */
const WALLET_EVERY_MS = 5 * MINUTE_MS;
const walletSeen = new Map<string, number>();

/** Between tests, and once a campaign is over. */
export const forgetWalletChecks = (): void => walletSeen.clear();

/** Stop rather than send half a campaign and have the rest refused: the wallet has to cover whoever is left. */
async function gate(doc: WaCampaignDoc): Promise<Gate> {
  const settings = await campaignSettings();
  const last = walletSeen.get(doc.campaign_id) ?? 0;
  if (!settings.whatsapp_block_low_wallet || doc.msg_rate <= 0 || Date.now() - last < WALLET_EVERY_MS) return null;
  const left = await WaCampaignRecipientModel.countDocuments({ campaign_id: doc.campaign_id, status: 'PENDING' });
  if (left === 0) return null;
  const estimate = await estimateCost(left, doc.template_category, true);
  if (estimate.enough === false) {
    return { pause: `The AiSensy wallet has ${estimate.currency}${estimate.wallet.balance} and the ${left} messages left cost about ${estimate.currency}${estimate.total}. Add credit, then resume.` };
  }
  walletSeen.set(doc.campaign_id, Date.now());
  return null;
}

async function deliver(doc: WaCampaignDoc, row: WaCampaignRecipientDoc): Promise<Delivery> {
  const filled = fillParams([...doc.template_params], asAccount(row));
  if (filled.missingReason) return { status: 'SKIPPED', reason_code: 'MISSING_VARIABLE', reason: filled.missingReason };
  const [template_params, buttons] = await Promise.all([personalParams(doc, row._id, filled.params), personalButtons(doc, row._id)]);
  const result = await aisensyService
    .send({
      campaign_name: doc.wa_campaign_name,
      destination: row.destination,
      user_name: row.name || row.destination,
      template_params,
      media: doc.media,
      buttons,
    })
    .catch((error: unknown) => ({ refused: (error instanceof Error && error.message) || 'Send failed' }));
  if ('refused' in result) return { status: 'FAILED', reason: result.refused, set: { template_params } };
  return { status: 'SENT', set: { template_params, submitted_message_id: result.submitted_message_id, cost: doc.msg_rate } };
}

/** A repeating campaign books its next run only once this one is done, so two runs can never overlap. */
async function afterLast(doc: WaCampaignDoc): Promise<void> {
  walletSeen.delete(doc.campaign_id);
  await scheduleNextInSeries(doc).catch((error) => logs.server.error('campaigns', 'nextInSeries', { error, campaign_id: doc.campaign_id }));
}

export const whatsappEngine = asEngine<WaCampaignDoc, WaCampaignRecipientDoc>({
  channel: 'WHATSAPP',
  campaigns: WaCampaignModel,
  rows: WaCampaignRecipientModel as never,
  perMinute: (settings) => settings.whatsapp_per_minute,
  plan: planWhatsapp,
  toRow,
  // The WhatsApp screens have always counted everybody the send walked over.
  recipientCount: (plan) => plan.send.length + plan.skip.length,
  beforeFirst,
  gate,
  deliver,
  afterLast,
});

const UNREACHED = ['FAILED', 'SKIPPED'];

/** Whoever a send did not reach, as they are now. Typed-in numbers are re-read from the campaign, the only place they ever were. */
async function peopleAgain(doc: WaCampaignDoc, rows: readonly WaCampaignRecipientDoc[]): Promise<Map<string, CampaignPerson>> {
  const refs = rows.flatMap((row) => (row.lead_type && row.lead_id ? [{ lead_type: row.lead_type, lead_id: row.lead_id }] : []));
  const [accounts, leads, typed] = await Promise.all([
    accountsByIds(rows.map((row) => row.user_id).filter(Boolean)),
    crmAudienceService.leadsByRef(refs).then(leadsAsPeople),
    doc.audience === 'MANUAL_NUMBERS' ? peopleOf(audienceOf(doc)) : [],
  ]);
  const people = new Map<string, CampaignPerson>();
  for (const person of await withFoundContacts([...accounts, ...leads])) people.set(`${person.type}:${String(person.id)}`, person);
  for (const person of typed) people.set(`#${person.name}`, person);
  return people;
}

const keyOf = (row: WaCampaignRecipientDoc): string => {
  if (row.lead_id) return `${row.lead_type}:${String(row.lead_id)}`;
  return row.user_id ? `USER:${String(row.user_id)}` : `#${row.name}`;
};

/** What an earlier try failed on says nothing about the next one. */
const NO_FAILURE = { failed_at: null, failure_code: '', failure_reason: '' };

/**
 * Line up the people a campaign did not reach, read again: a retry exists for
 * data that may have changed since. Nobody who joined the audience meanwhile is
 * pulled in, and whoever still cannot be reached keeps a row that says why.
 * Whoever was being written to when a send was cut off may have it already.
 */
export async function requeueUnreached(doc: WaCampaignDoc): Promise<number> {
  const unreached = { status: { $in: UNREACHED }, reason_code: { $ne: 'CANCELLED' }, reason: { $ne: INTERRUPTED } };
  const rows = await WaCampaignRecipientModel.find({ campaign_id: doc.campaign_id, ...unreached }).lean<WaCampaignRecipientDoc[]>();
  const people = await peopleAgain(doc, rows);
  const rowOf = new Map<CampaignPerson, WaCampaignRecipientDoc>();
  for (const row of rows) {
    const person = people.get(keyOf(row));
    // The account or the lead is gone: there is nobody left to try.
    if (person && !rowOf.has(person)) rowOf.set(person, row);
  }
  const [plan, sent] = await Promise.all([
    planFor(doc, [...rowOf.keys()]),
    WaCampaignRecipientModel.distinct('destination', { campaign_id: doc.campaign_id, $or: [{ status: 'SENT' }, { reason: INTERRUPTED }] }),
  ]);
  // Somebody else got this campaign, or may have, on the number they have now.
  const taken = new Set<string>(sent);
  const write = (person: CampaignPerson, set: Record<string, unknown>) => ({
    updateOne: { filter: { _id: rowOf.get(person)?._id }, update: { $set: set } },
  });
  const again = plan.send
    .filter((planned) => !taken.has(planned.address))
    .map((planned) =>
      write(planned.person, { ...toRow(doc, planned), slot: planned.address, status: 'PENDING', reason_code: '', ...NO_FAILURE, attempts: rowOf.get(planned.person)?.attempts ?? 1 })
    );
  const skip = [...plan.skip, ...plan.send.filter((planned) => taken.has(planned.address)).map((planned) => ({ ...planned, reason: 'DUPLICATE' as const }))];
  const still = skip.map((row) => write(row.person, { status: 'SKIPPED', reason_code: row.reason, reason: reasonText(row.reason, doc, row.person) }));
  if (again.length + still.length > 0) await WaCampaignRecipientModel.bulkWrite([...again, ...still], { ordered: false });
  await refreshCounts(whatsappEngine, doc.campaign_id);
  return again.length;
}

/** The fields that start, or start again, a campaign's send. */
export const startFields = (now: Date, prepared_at: Date | null) => ({
  status: 'SENDING' as const,
  engine: CAMPAIGN_ENGINE,
  error: null,
  started_at: now,
  prepared_at,
  hold_until: null,
  hold_reason: '',
});
