import type { Model } from 'mongoose';
import { LEAD_MODELS } from '@modules/crm/crm/leadModels';
import type { CrmLeadEntityType } from '@modules/crm/crm/crm.constants';
import { leadMemberFilter } from '@modules/crm/leadUserMatch/leadUserMatch';
import { placeUnplacedLeads } from '@modules/crm/leadGeo/leadGeo.place';
import { phoneKey } from '../leads/marketingLead.keys';
import { PRESENCE, presence } from './crmAudience.contact';
import {
  areaCentre,
  duplicateLeadIds,
  emailsOptedOut,
  latestEmailChecks,
  leadNumbers,
  leadsReached,
  leadsWithLog,
  phonesOptedOut,
  sentSince,
  type LookupCache,
} from './crmAudience.lookups';
import { DATED, NOTHING, anyOf, daysAgo, not, type AudienceLeadType, type CrmAudienceRule, type Filter } from './crmAudience.types';

/**
 * The questions a plain comparison cannot answer, each by its field's key. One
 * answer is one Mongo fragment for one of the CRM's lead types; a WhatsApp
 * lead's own are in crmAudience.wa.ts.
 */
export interface ConditionContext {
  type: CrmLeadEntityType;
  cache: LookupCache;
}

type Answer = (rule: CrmAudienceRule, ctx: ConditionContext) => Filter | Promise<Filter>;

export const values = (rule: CrmAudienceRule): string[] => rule.values ?? [];
const days = (rule: CrmAudienceRule): number => Number(rule.value);
/** A yes/no question answered by the filter that means yes. */
export const yesNo = (rule: CrmAudienceRule, yes: Filter): Filter => (rule.op === 'is_true' ? yes : not(yes));
/** "Is any of" answered by the filter that means one of them. */
export const picks = (rule: CrmAudienceRule, any: Filter): Filter => (rule.op === 'in' ? any : not(any));

async function emailQuality(rule: CrmAudienceRule, { cache }: ConditionContext): Promise<Filter> {
  const checks = await cache.once('emailChecks', latestEmailChecks);
  const asked = new Set(values(rule));
  const emails = [...checks]
    .filter(([, check]) => asked.has(check.status) || (asked.has('DISPOSABLE') && check.is_disposable) || (asked.has('ROLE') && check.is_role_account))
    .map(([email]) => email);
  const matches: Filter[] = [];
  if (emails.length > 0) matches.push({ 'contacts.email': { $in: emails } });
  if (asked.has('NOT_CHECKED')) matches.push({ contacts: { $elemMatch: { email: { $nin: ['', null, ...checks.keys()] } } } });
  return picks(rule, matches.length > 0 ? anyOf(matches) : NOTHING);
}

async function emailOptedOut(rule: CrmAudienceRule, { cache }: ConditionContext): Promise<Filter> {
  const emails = await cache.once('emailsOptedOut', emailsOptedOut);
  return yesNo(rule, emails.length > 0 ? { 'contacts.email': { $in: emails } } : NOTHING);
}

async function whatsappOptedOut(rule: CrmAudienceRule, { cache, type }: ConditionContext): Promise<Filter> {
  const [out, numbers] = await Promise.all([
    cache.once('phonesOptedOut', phonesOptedOut),
    cache.once(`numbers:${type}`, () => leadNumbers(type)),
  ]);
  const hit = numbers.filter((number) => out.has(phoneKey(number)));
  const matches = hit.length > 0 ? anyOf([{ 'contacts.mobile_number': { $in: hit } }, { 'contacts.whatsapp_number': { $in: hit } }]) : NOTHING;
  return yesNo(rule, matches);
}

/** LEAD_MODELS is a union of five models; the two reads made here are the same on each. */
const modelOf = (type: CrmLeadEntityType) => LEAD_MODELS[type] as unknown as Pick<Model<unknown>, 'distinct'>;

const member = (ctx: ConditionContext, account: Filter): Promise<Filter> =>
  ctx.cache.once(`member:${ctx.type}:${JSON.stringify(account)}`, () => leadMemberFilter(modelOf(ctx.type), account));

/** The questions about the Duncit account behind a lead, for whoever finds the leads that accounts like this are behind. */
export function accountAnswers<C>(membersLike: (ctx: C, account: Filter) => Promise<Filter>) {
  return {
    is_member: async (rule: CrmAudienceRule, ctx: C): Promise<Filter> => yesNo(rule, await membersLike(ctx, {})),
    member_platform: async (rule: CrmAudienceRule, ctx: C): Promise<Filter> =>
      picks(rule, await membersLike(ctx, { 'activity.platforms': { $in: values(rule) } })),
    /** A lead with no account is never in these. */
    member_last_active: (rule: CrmAudienceRule, ctx: C): Promise<Filter> => {
      switch (rule.op) {
        case 'last_days':
          return membersLike(ctx, { 'activity.last_at': { $gte: daysAgo(days(rule)) } });
        case 'not_last_days':
          return membersLike(ctx, { $or: [{ 'activity.last_at': { $lt: daysAgo(days(rule)) } }, { 'activity.last_at': null }] });
        case 'ever':
          return membersLike(ctx, { 'activity.last_at': DATED });
        default:
          return membersLike(ctx, { 'activity.last_at': null });
      }
    },
  };
}

/** Turn "since when" into the four things an activity can be asked. */
export async function since(rule: CrmAudienceRule, happened: (from?: Date) => Promise<Filter>): Promise<Filter> {
  switch (rule.op) {
    case 'last_days':
      return happened(daysAgo(days(rule)));
    case 'not_last_days':
      return not(await happened(daysAgo(days(rule))));
    case 'ever':
      return happened();
    default:
      return not(await happened());
  }
}

/** What each logged activity is called on the lead and in the call and email logs. */
const LOGGED: Readonly<Record<string, { activity: string[]; log: string[] }>> = {
  last_activity: { activity: ['EMAIL', 'CALL', 'NOTE'], log: ['EMAIL', 'CALL'] },
  last_call: { activity: ['CALL'], log: ['CALL'] },
  last_email: { activity: ['EMAIL'], log: ['EMAIL'] },
  last_note: { activity: ['NOTE'], log: [] },
};

const logged =
  (key: string): Answer =>
  (rule, { type }) =>
    since(rule, async (from) => {
      const { activity, log } = LOGGED[key];
      const onLead: Filter = {
        activity_log: { $elemMatch: { type: { $in: activity }, deleted_at: null, ...(from ? { created_at: { $gte: from } } : {}) } },
      };
      if (log.length === 0) return onLead;
      const ids = await leadsWithLog(type, { type: { $in: log } }, from);
      return anyOf([onLead, { _id: { $in: ids } }]);
    });

const inbound: Answer = (rule, { type }) =>
  since(rule, async (from) => ({ _id: { $in: await leadsWithLog(type, { direction: 'INBOUND' }, from) } }));

/** When a campaign message last really went to a lead of this type. */
export const reachedBy = (channel: 'EMAIL' | 'WHATSAPP', type: AudienceLeadType, rule: CrmAudienceRule): Promise<Filter> =>
  since(rule, async (from) => ({ _id: { $in: await leadsReached(channel, type, from ? sentSince(from) : {}) } }));

const reached =
  (channel: 'EMAIL' | 'WHATSAPP'): Answer =>
  (rule, { type }) =>
    reachedBy(channel, type, rule);

const engaged =
  (field: 'opened_at' | 'clicked_at'): Answer =>
  async (rule, { type }) =>
    yesNo(rule, { _id: { $in: await leadsReached('EMAIL', type, { [field]: DATED }) } });

async function duplicate(rule: CrmAudienceRule, { cache }: ConditionContext): Promise<Filter> {
  return yesNo(rule, { _id: { $in: await cache.once('duplicates', duplicateLeadIds) } });
}

const EARTH_KM = 6378.1;

/** Within a radius of an admin Location: values are [city, area, km]. */
async function near(rule: CrmAudienceRule, { type, cache }: ConditionContext): Promise<Filter> {
  const [city, area, km] = values(rule);
  const centre = await cache.once(`centre:${city}:${area}`, () => areaCentre(city, area));
  // A Location renamed or removed since the list was saved: nobody is near a place nobody can find.
  if (!centre) return NOTHING;
  await cache.once(`placed:${type}`, () => placeUnplacedLeads(type));
  return { geo: { $geoWithin: { $centerSphere: [[centre.lng, centre.lat], Number(km) / EARTH_KM] } } };
}

const presenceAnswers: Record<string, Answer> = Object.fromEntries(
  Object.keys(PRESENCE).map((key): [string, Answer] => [key, (rule) => presence(key, rule.op === 'is_true')])
);

export const ANSWERS: Readonly<Record<string, Answer>> = {
  ...presenceAnswers,
  ...accountAnswers(member),
  email_quality: emailQuality,
  email_opted_out: emailOptedOut,
  whatsapp_opted_out: whatsappOptedOut,
  near,
  last_activity: logged('last_activity'),
  last_call: logged('last_call'),
  last_email: logged('last_email'),
  last_note: logged('last_note'),
  last_inbound: inbound,
  campaign_email: reached('EMAIL'),
  campaign_whatsapp: reached('WHATSAPP'),
  campaign_opened: engaged('opened_at'),
  campaign_clicked: engaged('clicked_at'),
  is_duplicate: duplicate,
};
