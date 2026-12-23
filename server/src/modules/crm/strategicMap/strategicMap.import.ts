import { pdfPages } from '@services/pdf/read';
import { logs } from '@observability/log';
import { inSequence } from '@utils/in-sequence';
import { duplicatePhoneKey } from '@modules/crm/leadDuplicate/leadDuplicate.match';
import { findInstagramDuplicates, findLeadDuplicates } from '@modules/crm/leadDuplicate/leadDuplicate.service';
import { leadModel } from '@modules/crm/leadQuality/leadQuality.lead';
import { extractEmails, extractPhones } from '@modules/crm/marketing/igLeads/igLead.contacts';
import { isInCity, type StrategicViewer } from '@modules/crm/strategic/strategic.access';
import { badInput } from '@modules/crm/strategic/strategic.config';
import { RECORD_LEAD_TYPE, STRATEGIC_TYPES } from '@modules/crm/strategic/strategic.constants';
import { entitiesByIds, syncLeads, syncPartners } from '@modules/crm/strategic/strategic.entities';
import { StrategicEntityModel, type StrategicEntityDoc } from '@modules/crm/strategic/strategic.model';
import { loadProfiles } from '@modules/crm/strategic/strategic.profile';
import { distanceKm } from '@modules/platform/location/location.geo';
import { plainText } from './strategicMap.address';
import { MAP_LIMITS, NEARBY_TYPES, TYPE_OF_LEAD, type NearbyType } from './strategicMap.constants';
import { isThere, spotOf } from './strategicMap.find';
import { partnerKeys } from './strategicMap.identity';
import { StrategicMatchModel, type MapDoc, type MatchDoc } from './strategicMap.model';
import { recordView } from './strategicMap.view';

/**
 * Reading a list back from a PDF: an exported one, or any file that names
 * people Duncit already has. Each record reference, phone, email and Instagram
 * account in it is looked up among the CRM leads and onboarded partners. What
 * is found is offered for a shortlist; what is not is listed and left alone.
 * Nobody is added to the CRM, and the file itself is not kept.
 */

export type MatchedBy = 'REFERENCE' | 'PHONE' | 'EMAIL' | 'INSTAGRAM' | 'NAME';

export interface PdfTokens {
  ids: string[];
  phones: string[];
  emails: string[];
  handles: string[];
  lines: string[];
}

const REFERENCE = /\b[0-9a-f]{24}\b/gi;
/** A handle read from text can end in the dots of the sentence; they are not part of it. */
function withoutTrailingDots(handle: string): string {
  let end = handle.length;
  while (end > 0 && handle[end - 1] === '.') end -= 1;
  return handle.slice(0, end);
}
const HANDLE = /(?:instagram\.com\/|(?<![\w.])@)([a-z0-9_][a-z0-9._]{1,29})/gi;
/** Instagram addresses that are pages of the site, not an account. */
const NOT_ACCOUNTS = new Set(['p', 'reel', 'reels', 'explore', 'stories', 'accounts']);

const unique = (values: readonly string[]) => [...new Set(values)];

/** Everything in the text that can name one record. */
export function tokensIn(text: string): PdfTokens {
  const lines = text.split('\n').map((line) => line.trim()).filter(Boolean);
  const ids = unique((text.match(REFERENCE) ?? []).map((id) => id.toLowerCase()));
  // A reference is digits too, and must not be read as a phone.
  const plain = lines.map((line) => line.replaceAll(REFERENCE, ' '));
  const handles = [...text.matchAll(HANDLE)].map(([, handle]) => withoutTrailingDots(handle.toLowerCase()));
  return {
    ids,
    phones: unique(plain.flatMap(extractPhones)),
    emails: unique(plain.flatMap(extractEmails)),
    handles: unique(handles.filter((handle) => !NOT_ACCOUNTS.has(handle))).slice(0, MAP_LIMITS.pdfHandles),
    lines,
  };
}

async function textOf(base64: string): Promise<string> {
  const file = Buffer.from(base64.replace(/^data:[^,]*,/, ''), 'base64');
  if (file.length > MAP_LIMITS.pdfBytes) throw badInput('This PDF is larger than 5 MB. Split it and try again.');
  if (file.subarray(0, 5).toString('latin1') !== '%PDF-') throw badInput('That file is not a PDF.');
  const pages = await pdfPages(file).catch((error: unknown) => {
    logs.server.warn('strategic-map', 'read-pdf', { error, msg: 'an uploaded PDF could not be read' });
    throw badInput('This PDF could not be read. Check that it opens and has no password.');
  });
  if (pages.length > MAP_LIMITS.pdfPages) throw badInput(`This PDF has more than ${MAP_LIMITS.pdfPages} pages. Split it and try again.`);
  const text = pages.map((page) => page.text).join('\n');
  if (!text.trim()) throw badInput('This PDF has no text in it; it may be a scan. Export the list from Duncit, or save the file as text first.');
  return text;
}

/** A record the file names, with the words in the file that named it. */
interface Hit {
  by: MatchedBy;
  token: string;
}
type Hits = Array<Hit & { entity: StrategicEntityDoc }>;

async function leadsAs(type: NearbyType, ids: readonly string[]): Promise<Map<string, StrategicEntityDoc>> {
  if (ids.length === 0) return new Map();
  const leads = await leadModel(RECORD_LEAD_TYPE[type]).find({ _id: { $in: [...ids] } }).sort({ _id: 1 }).limit(ids.length).lean();
  const entities = await syncLeads(type, leads);
  return new Map(leads.map((lead, index) => [String(lead._id), entities[index]]));
}

async function byReference(ids: readonly string[]): Promise<Hits> {
  if (ids.length === 0) return [];
  const known = await StrategicEntityModel.find({ $or: [{ _id: { $in: [...ids] } }, { partner_id: { $in: [...ids] } }] }).lean<StrategicEntityDoc[]>();
  const perType = await inSequence(NEARBY_TYPES, (type) => leadsAs(type, ids));
  const hit = (token: string, entity: StrategicEntityDoc) => ({ by: 'REFERENCE' as const, token, entity });
  return [...known.flatMap((entity) => ids.filter((id) => id === String(entity._id) || id === entity.partner_id).map((id) => hit(id, entity))), ...perType.flatMap((leads) => [...leads].map(([id, entity]) => hit(id, entity)))];
}

interface LeadHit extends Hit {
  type: NearbyType;
  lead_id: string;
}

async function byLead({ phones, emails, handles }: PdfTokens): Promise<Hits> {
  const contacts = [...phones.map((mobile_number) => ({ mobile_number })), ...emails.map((email) => ({ email }))];
  const direct = contacts.length > 0 ? await findLeadDuplicates({ contacts }) : [];
  const social = await inSequence(handles, async (handle) => (await findInstagramDuplicates(handle)).map((row) => ({ ...row, field: 'INSTAGRAM' as const, value: handle })));
  const hits = [...direct, ...social.flat()].flatMap((row): LeadHit[] => {
    const type = TYPE_OF_LEAD[row.entity_type];
    return type === 'ECOMM' || row.field === 'WEBSITE' ? [] : [{ by: row.field, token: row.value, type, lead_id: row.lead_id }];
  });
  const perType = await inSequence(NEARBY_TYPES, async (type) => {
    const own = hits.filter((hit) => hit.type === type);
    const entities = await leadsAs(type, unique(own.map((hit) => hit.lead_id)));
    return [...entities].flatMap(([id, entity]) => own.filter((hit) => hit.lead_id === id).map(({ by, token }) => ({ by, token, entity })));
  });
  return perType.flat();
}

/** Onboarded partners, who keep their phone and email on their own record and not on a lead. */
async function byPartner({ phones, emails }: PdfTokens): Promise<Hits> {
  const wanted = new Map<string, Hit>([
    ...phones.map((token) => [`phone:${duplicatePhoneKey(token)}`, { by: 'PHONE', token }] as const),
    ...emails.map((token) => [`email:${token}`, { by: 'EMAIL', token }] as const),
  ]);
  if (wanted.size === 0) return [];
  const perType = await inSequence(STRATEGIC_TYPES, async (type) => {
    await syncPartners(type);
    const rows = await StrategicEntityModel.find({ entity_type: type, partner_id: { $type: 'string' }, onboarding_status: { $ne: 'NOT_ONBOARDED' } }).lean<StrategicEntityDoc[]>();
    const partners = (await loadProfiles(rows)).map((profile) => profile.partner).filter((partner) => partner !== null);
    const keysOf = await partnerKeys(type, partners);
    return rows.flatMap((entity) =>
      keysOf(entity.partner_id).flatMap((key) => {
        const hit = wanted.get(key);
        return hit ? [{ ...hit, entity }] : [];
      })
    );
  });
  return perType.flat();
}

/** A line that is exactly a listed record's name, when only one record is called that. */
async function byName(lines: readonly string[], listed: readonly MatchDoc[]): Promise<Hits> {
  const written = new Map(lines.map((line) => [plainText(line), line]));
  const named = listed.filter((row) => written.has(plainText(row.name)));
  const alone = named.filter((row) => named.filter((other) => plainText(other.name) === plainText(row.name)).length === 1);
  const entities = new Map((await entitiesByIds(alone.map((row) => row.target_id))).map((entity) => [String(entity._id), entity]));
  return alone.flatMap((row) => {
    const entity = entities.get(row.target_id);
    return entity ? [{ by: 'NAME' as const, token: String(written.get(plainText(row.name))), entity }] : [];
  });
}

/** Read a PDF against one map. Nothing is written: the person picks what to keep. */
export async function readNearbyPdf(viewer: StrategicViewer, anchor: StrategicEntityDoc, map: MapDoc | null, base64: string) {
  const tokens = tokensIn(await textOf(base64));
  const anchorId = String(anchor._id);
  const listed = await StrategicMatchModel.find({ anchor_id: anchorId }).lean<MatchDoc[]>();
  const hits = [...(await byReference(tokens.ids)), ...(await byLead(tokens)), ...(await byPartner(tokens)), ...(await byName(tokens.lines, listed))];
  // A lead already listed as part of another record answers with that record.
  const listedAs = new Map(listed.flatMap((row) => [row.target_id, ...[row.lead_id, ...row.also_lead_ids].map((id) => `${row.entity_type}:${id}`)].map((key) => [key, row.target_id] as const)));
  const idOf = (entity: StrategicEntityDoc) => listedAs.get(`${entity.entity_type}:${entity.lead_id}`) ?? String(entity._id);
  const found = new Map<string, MatchedBy>();
  for (const { by, entity } of hits) {
    const id = idOf(entity);
    if (id !== anchorId && !found.has(id)) found.set(id, by);
  }
  const profiles = (await loadProfiles(await entitiesByIds([...found.keys()]))).filter((profile) => isThere(profile) && isInCity(viewer, profile.entity));
  const centre = map?.centre ?? null;
  const rows = profiles.map((profile) => {
    const id = String(profile.entity._id);
    const spot = spotOf(profile);
    const distance_km = spot && centre ? Math.round(distanceKm(centre, spot.point) * 1000) / 1000 : null;
    return { record: recordView(profile.entity), matched_by: found.get(id) as MatchedBy, distance_km, inside_radius: distance_km !== null && map !== null && distance_km <= map.radius_km, in_list: listedAs.has(id) };
  });
  const matched = new Set(hits.map((hit) => hit.token));
  const unmatched = [...tokens.ids, ...tokens.phones, ...tokens.emails, ...tokens.handles.map((handle) => `@${handle}`)].filter((token) => !matched.has(token.replace(/^@/, '')));
  rows.sort((one, two) => (one.distance_km ?? Infinity) - (two.distance_km ?? Infinity));
  return { rows, unmatched: unmatched.slice(0, MAP_LIMITS.pdfUnmatched), unmatched_total: unmatched.length };
}
