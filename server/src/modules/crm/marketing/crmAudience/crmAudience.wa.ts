import { UserModel } from '@modules/access/user/user.model';
import { CRM_LEAD_ENTITY_TYPES } from '@modules/crm/crm/crm.constants';
import { duplicatePhoneKey } from '@modules/crm/leadDuplicate/leadDuplicate.match';
import { leadQueryFilter } from '@modules/crm/whatsapp/whatsapp.filters';
import { duncitUserIds } from '@modules/crm/whatsapp/whatsapp.users';
import { logs } from '@observability/log';
import { accountAnswers, picks, reachedBy, since, values, yesNo } from './crmAudience.conditions';
import { WA_BLANK, type FieldDef } from './crmAudience.fields';
import { asText, leadNumbers, whatsappOptOuts, type LookupCache } from './crmAudience.lookups';
import { pathOf, plainFilter } from './crmAudience.plain';
import { SOURCES, WA_LEAD_SOURCE, WA_SCOPE } from './crmAudience.source';
import { DATED, EVERYTHING, FILLED, NOTHING, anyOf, type CrmAudienceRule, type Filter } from './crmAudience.types';

/**
 * What each filter means for a WhatsApp lead. A field it keeps as a CRM lead
 * does is the same plain comparison; the rest are here, under another path or
 * with an answer of their own. A field it has nothing for names the CRM's lead
 * types in the catalogue, and is never asked of one.
 */

type WaAnswer = (rule: CrmAudienceRule, cache: LookupCache) => Filter | Promise<Filter>;

const HAS_NUMBER: Filter = { phone: FILLED };
const ASKED_TO_STOP: Filter = { opted_out_at: DATED };

const hasNumber: WaAnswer = (rule) => yesNo(rule, HAS_NUMBER);

/** Told us by message, or switched off on a Duncit screen: the send refuses both. */
async function optedOut(rule: CrmAudienceRule, cache: LookupCache): Promise<Filter> {
  const numbers = await cache.once('whatsappOptOuts', whatsappOptOuts);
  return yesNo(rule, anyOf([ASKED_TO_STOP, { phone: { $in: numbers } }]));
}

/** Tags somebody gave it and tags the AI did: the CRM shows both as its tags. */
const TAG_PATHS = ['tags', 'ai_tags'] as const;
const tagged: WaAnswer = (rule) => picks(rule, anyOf(TAG_PATHS.map((path) => ({ [path]: { $in: values(rule) } }))));

const cameFrom: WaAnswer = (rule) => picks(rule, values(rule).includes(WA_LEAD_SOURCE) ? EVERYTHING : NOTHING);

const allPhones = (cache: LookupCache): Promise<string[]> =>
  cache.once('waPhones', async () => asText(await SOURCES.WA_USER_LEAD.leads.distinct('phone', WA_SCOPE)));

/**
 * The WhatsApp leads whose number an open account of this kind holds. Looked up
 * by number: the account id a lead was stored with is as old as the lead.
 */
const members = (cache: LookupCache, account: Filter): Promise<Filter> =>
  cache.once(`waMember:${JSON.stringify(account)}`, async () => {
    const owners = await cache.once('waOwners', async () => duncitUserIds(await allPhones(cache)));
    const held = await UserModel.distinct('_id', { $and: [{ _id: { $in: [...owners.values()] } }, account] });
    const like = new Set(held.map(String));
    return { phone: { $in: [...owners].filter(([, id]) => like.has(String(id))).map(([phone]) => phone) } };
  });

const OWNER_ANSWERS = accountAnswers(members);

/** Also in the CRM as a lead of another kind, by the CRM's own phone rule. Two WhatsApp leads never share a number. */
async function duplicate(rule: CrmAudienceRule, cache: LookupCache): Promise<Filter> {
  const held = await Promise.all(CRM_LEAD_ENTITY_TYPES.map((type) => cache.once(`numbers:${type}`, () => leadNumbers(type))));
  const keys = new Set(held.flat().map(duplicatePhoneKey).filter(Boolean));
  const phones = await allPhones(cache);
  return yesNo(rule, { phone: { $in: phones.filter((phone) => keys.has(duplicatePhoneKey(phone))) } });
}

/** Who a CRM list of WhatsApp leads holds — its hand-picked members, or what its saved filter matches. Null when it cannot be read. */
async function listFilter(id: string): Promise<Filter | null> {
  try {
    return await leadQueryFilter({ list_id: id });
  } catch (error) {
    logs.server.warn('crmAudience', 'waList', { error, list_id: id });
    return null;
  }
}

/**
 * In a list, or in none of these. One deleted since holds nobody — but it can no
 * longer say who to leave out either, so leaving its people out matches nobody
 * rather than everybody it was there to keep away.
 */
async function inList(rule: CrmAudienceRule, cache: LookupCache): Promise<Filter> {
  const read = await Promise.all(values(rule).map((id) => cache.once(`waList:${id}`, () => listFilter(id))));
  const lists = read.filter((list): list is Filter => list !== null);
  if (lists.length === 0 || (rule.op === 'not_in' && lists.length < read.length)) return NOTHING;
  return picks(rule, anyOf(lists));
}

const seenAt =
  (path: string): WaAnswer =>
  (rule) =>
    since(rule, (from) => Promise.resolve({ [path]: from ? { $gte: from } : DATED }));

export const WA_ANSWERS: Readonly<Record<string, WaAnswer>> = {
  ...OWNER_ANSWERS,
  has_mobile: hasNumber,
  has_whatsapp: hasNumber,
  whatsapp_opted_out: optedOut,
  lead_source: cameFrom,
  tags: tagged,
  campaign_whatsapp: (rule) => reachedBy('WHATSAPP', 'WA_USER_LEAD', rule),
  is_duplicate: duplicate,
  wa_list: inList,
  wa_opted_out: (rule) => yesNo(rule, ASKED_TO_STOP),
  wa_is_duncit_user: OWNER_ANSWERS.is_member,
  wa_last_message: seenAt('last_message_at'),
  wa_last_sent: seenAt('last_sent_at'),
  wa_last_received: seenAt('last_received_at'),
};

/** Fields a WhatsApp lead keeps under another name. */
const WA_STORED: Readonly<Record<string, Partial<FieldDef>>> = {
  lead_status: { path: 'stage', blank: WA_BLANK.stage },
  created_at: { path: 'imported_at' },
};

const waDef = (def: FieldDef): FieldDef => ({ ...def, ...WA_STORED[def.key] });

/** Where a WhatsApp lead keeps the values this field can be asked for. */
export const waPathsOf = (def: FieldDef): readonly string[] => (def.key === 'tags' ? TAG_PATHS : [pathOf(waDef(def))]);

/** One filter, as the Mongo fragment it is for a WhatsApp lead. */
export function waFilter(def: FieldDef, rule: CrmAudienceRule, cache: LookupCache): Filter | Promise<Filter> {
  const answer = WA_ANSWERS[def.key];
  return answer ? answer(rule, cache) : plainFilter(waDef(def), rule);
}
