import { distanceKm } from '@modules/platform/location/location.geo';
import { leadPlace, placeResolver } from '@modules/crm/leadGeo/leadGeo.place';
import { discoveryReader } from '@modules/crm/marketing/igLeads/igLead.discovery';
import type { QualityActor } from '@modules/crm/leadQuality/leadQualityConfig.service';
import { instagramInput, placeInput, withAiEvidence } from '@modules/crm/leadResearch/leadResearch.discoveryStep';
import { LeadCandidateModel, type LeadCandidateDoc } from '@modules/crm/leadResearch/leadResearch.model';
import { leadResearchService, type SaveInput } from '@modules/crm/leadResearch/leadResearch.service';
import { inSequence } from '@utils/in-sequence';
import { LEAD_TYPE_OF, STRATEGIC_LIMITS, type StrategicType } from './strategic.constants';
import type { StrategicConfig } from './strategic.config';
import { connect, pointOf, type Located } from './strategic.entities';
import { farApart, identify, knownAs, sameContact, type Identified, type KnownPartner } from './strategic.identity';
import { listingPoint } from './strategic.location';
import { StrategicEntityModel, type StrategicEntityDoc, type StrategicStats } from './strategic.model';
import { cachedPlaces, cachedProfiles } from './strategic.reader';

/**
 * One public search of a research: run it, throw away what is outside the
 * radius, queue the rest through Lead Research (cleaned, de-duplicated and
 * scored there), and connect each to the anchor.
 *
 * A Google listing carries its own pin. An Instagram profile does not: its
 * place is only taken from words the profile itself uses, and when it names no
 * area the result says its location is not confirmed and has no distance.
 */

export interface SearchTask {
  target: StrategicType;
  source: 'GOOGLE_MAPS' | 'INSTAGRAM';
  query: string;
}

export interface SearchContext {
  anchor: StrategicEntityDoc;
  config: StrategicConfig;
  jobId: string;
  actor: QualityActor;
  known: readonly KnownPartner[];
  category: string;
}

export type StatChange = Partial<Record<keyof StrategicStats, number>>;

export interface SearchOutcome {
  stats: StatChange;
  notes: string[];
  /** Candidates that may go to the CRM if they qualify. */
  candidates: string[];
}

interface Found {
  input: SaveInput;
  located: Located | null;
}

const { resultsPerSearch } = STRATEGIC_LIMITS;
const plain = (value: string) => ` ${value.toLowerCase().replaceAll(/[^\p{L}\p{N}]+/gu, ' ').trim()} `;
const says = (text: string, word: string) => word.trim() !== '' && plain(text).includes(plain(word));

async function foundPlaces(task: SearchTask, context: SearchContext): Promise<Found[]> {
  const { city } = context.anchor;
  const hits = (await cachedPlaces(task.query)).slice(0, resultsPerSearch);
  return Promise.all(
    hits.map(async (hit) => {
      const inCity = !city || says(hit.address, city);
      return { input: placeInput(hit, { city: inCity ? city : '', locality: '', category: context.category }), located: await listingPoint(hit, inCity ? city : '') };
    })
  );
}

/** The anchor's own area, when the profile itself names it. */
async function placeByWords(text: string, anchor: StrategicEntityDoc): Promise<Located | null> {
  if (!says(text, anchor.area) || !says(text, anchor.city)) return null;
  const place = await leadPlace({ city: anchor.city, area: anchor.area }, placeResolver());
  if (place?.precision !== 'AREA') return null;
  return {
    point: place.point,
    place: { address: `${anchor.area}, ${anchor.city}`, district: '', state: '', postal_code: '', precision: 'AREA', source: 'LOCALITY', centre_kind: 'APPROXIMATE', label: anchor.area, verified_at: new Date() },
  };
}

async function foundProfiles(task: SearchTask, context: SearchContext): Promise<Found[]> {
  const hits = (await cachedProfiles(task.query)).slice(0, resultsPerSearch);
  const reader = await discoveryReader();
  const { anchor, category } = context;
  return inSequence(hits, async (hit) => {
    const profile = reader ? await reader.read(hit.username) : null;
    const text = `${profile?.bio ?? ''} ${hit.snippet}`;
    const located = await placeByWords(text, anchor);
    return { input: instagramInput(hit, profile, { city: says(text, anchor.city) ? anchor.city : '', locality: located ? anchor.area : '', category }), located };
  });
}

interface Saved {
  candidate: LeadCandidateDoc;
  located: Located | null;
  branch: boolean;
  /** Found before, in this research or an earlier one. */
  again: boolean;
}

/** Another address of a business already found: saved on its own phone or email, or null when it has neither. */
async function separateBranch(item: Found, type: StrategicType, context: SearchContext): Promise<Saved | null> {
  const own: SaveInput = { ...item.input, website: '', instagram: '' };
  const report = await leadResearchService.saveCandidates(LEAD_TYPE_OF[type], [own], context.actor, { origin: 'DISCOVERY', via: 'AI', job_id: context.jobId, external: false });
  const [saved] = [...report.saved, ...report.duplicates];
  const [again] = report.already_queued;
  const candidate = saved ?? (again ? await LeadCandidateModel.findById(again.candidate_id).lean<LeadCandidateDoc>() : null);
  return candidate ? { candidate, located: item.located, branch: true, again: !saved } : null;
}

/** The candidate behind an input that was already queued, stored apart when it is another branch. */
async function queuedCandidate(id: string, item: Found, type: StrategicType, context: SearchContext): Promise<Saved | null> {
  const queued = await LeadCandidateModel.findById(id).lean<LeadCandidateDoc>();
  if (!queued) return null;
  const own = await StrategicEntityModel.findOne({ entity_type: type, candidate_id: id }).lean<StrategicEntityDoc>();
  const before = own ?? (await knownAs(type, queued, context.known));
  // What waits for a person to confirm keeps waiting, however often it is found again.
  const same = { candidate: queued, branch: own?.identity_pending === true, again: true };
  if (!before || !farApart(item.located, before)) return { ...same, located: item.located };
  // One phone or email is one business: it stays where it was first found.
  return sameContact(item.input, queued) ? { ...same, located: null } : separateBranch(item, type, context);
}

/** Queue one find. What could not be queued leaves a note that says why. */
async function saveFound(item: Found, type: StrategicType, context: SearchContext, notes: string[]): Promise<Saved[]> {
  const report = await leadResearchService.saveCandidates(LEAD_TYPE_OF[type], [item.input], context.actor, { origin: 'DISCOVERY', via: 'AI', job_id: context.jobId, external: true });
  const saved: Saved[] = [...report.saved, ...report.duplicates].map((candidate) => ({ candidate, located: item.located, branch: false, again: false }));
  for (const refused of report.refused) notes.push(`${refused.name}: ${refused.reasons.join('; ')}`);
  await inSequence(report.already_queued, async ({ candidate_id }) => {
    const queued = await queuedCandidate(candidate_id, item, type, context);
    if (queued) saved.push(queued);
    else notes.push(`${item.input.name}: another branch of a known business with no phone or email of its own, so it could not be told apart.`);
  });
  return saved;
}

const bump = (stats: StatChange, key: keyof StrategicStats, by = 1) => {
  stats[key] = (stats[key] ?? 0) + by;
};

function countIdentity(stats: StatChange, { entity, kind }: Identified, again: boolean): void {
  const isKnown = kind === 'PARTNER' || kind === 'LEAD';
  if (isKnown || again) bump(stats, 'duplicates');
  if (isKnown) return;
  if (kind === 'BRANCH') bump(stats, 'pending');
  else if (entity.qualification === 'QUALIFIED') bump(stats, 'verified');
}

/** Straight-line km from the anchor; null when either place is unknown. */
export function distanceFrom(anchor: StrategicEntityDoc, target: StrategicEntityDoc): number | null {
  const [from, to] = [pointOf(anchor), pointOf(target)];
  return from && to ? Math.round(distanceKm(from, to) * 100) / 100 : null;
}

/** Decide who a saved candidate is, count it, and connect it to the anchor. */
async function connectFound({ candidate, located, branch, again }: Saved, type: StrategicType, { anchor, known, jobId }: SearchContext, outcome: SearchOutcome): Promise<void> {
  const identified = await identify(type, candidate, located, known, branch);
  const { entity, kind } = identified;
  if (String(entity._id) === String(anchor._id)) return;
  countIdentity(outcome.stats, identified, again);
  await connect({ anchor, target: entity, distance_km: distanceFrom(anchor, entity), job_id: jobId });
  if (kind === 'CANDIDATE') outcome.candidates.push(String(entity._id));
}

export async function runSearch(task: SearchTask, context: SearchContext): Promise<SearchOutcome> {
  const { anchor, config, jobId } = context;
  const outcome: SearchOutcome = { stats: { searches: 1 }, notes: [], candidates: [] };
  const all = task.source === 'GOOGLE_MAPS' ? await foundPlaces(task, context) : await foundProfiles(task, context);
  bump(outcome.stats, 'discovered', all.length);
  const centre = pointOf(anchor);
  const inside = all.filter(({ located }) => !centre || !located || distanceKm(centre, located.point) <= config.radius_km);
  bump(outcome.stats, 'outside_radius', all.length - inside.length);
  bump(outcome.stats, 'unconfirmed_location', inside.filter(({ located }) => !located).length);
  const read = await withAiEvidence(inside.map((item) => item.input), LEAD_TYPE_OF[task.target], `strategic ${jobId}`);
  if (read.note) outcome.notes.push(read.note);
  // One at a time: the next find may be a branch of this one, and is compared with what this one became.
  await inSequence(inside, async (item, index) => {
    const saved = await saveFound({ ...item, input: read.inputs[index] }, task.target, context, outcome.notes);
    await inSequence(saved, (row) => connectFound(row, task.target, context, outcome));
  });
  return outcome;
}
