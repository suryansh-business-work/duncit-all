import { scoreCompatibility, weightsProblem, type CompatibilityResult } from './strategic.compatibility';
import type { CompatibilityWeights } from './strategic.constants';
import { badInput, type StrategicConfig } from './strategic.config';
import { pairOf } from './strategic.entities';
import { StrategicRelationModel, StrategicSettingsModel, type StoredCompatibility, type StrategicEntityDoc, type StrategicRelationDoc, type StrategicSettingsDoc } from './strategic.model';
import { capacityOf, completedEvents, hasContact, pricingOf, sideOf, type StrategicProfile } from './strategic.profile';

/**
 * Scoring a connection both ways and keeping the answer with its breakdown,
 * rules version and weights version, so a score can always be explained.
 */

export interface ScoringRules {
  weights: CompatibilityWeights;
  weights_version: number;
}

async function settingsDoc(): Promise<StrategicSettingsDoc> {
  return (await StrategicSettingsModel.findOneAndUpdate({ key: 'default' }, { $setOnInsert: { key: 'default' } }, { upsert: true, new: true, setDefaultsOnInsert: true }).lean<StrategicSettingsDoc>()) as StrategicSettingsDoc;
}

export async function scoringRules(): Promise<ScoringRules> {
  const doc = await settingsDoc();
  const { category, proximity, events, pricing, capacity, contact } = doc.weights;
  return { weights: { category, proximity, events, pricing, capacity, contact }, weights_version: doc.weights_version };
}

/** New weights apply to the next scoring; stored scores keep saying which weights made them. */
export async function saveWeights(weights: CompatibilityWeights, actor: { id: string | null; name: string }): Promise<ScoringRules> {
  const problem = weightsProblem(weights);
  if (problem) throw badInput(problem);
  await settingsDoc();
  await StrategicSettingsModel.updateOne({ key: 'default' }, { $set: { weights, updated_by: actor }, $inc: { weights_version: 1 } });
  return scoringRules();
}

const stored = (result: CompatibilityResult, rules: ScoringRules, at: Date): StoredCompatibility => ({
  score: result.score,
  breakdown: result.breakdown,
  rules_version: result.rules_version,
  weights_version: rules.weights_version,
  calculated_at: at,
});

export interface ScoredPair {
  relation: StrategicRelationDoc;
  /** The anchor looking at the target. */
  forward: StoredCompatibility;
}

/** Score one connection in both directions and store it. */
export async function scorePair(anchor: StrategicProfile, target: StrategicProfile, relation: StrategicRelationDoc, rules: ScoringRules): Promise<ScoredPair> {
  const [from, to] = [sideOf(anchor), sideOf(target)];
  const there = scoreCompatibility(from, to, relation.distance_km ?? null, rules.weights);
  const back = scoreCompatibility(to, from, relation.distance_km ?? null, rules.weights);
  const now = new Date();
  const [forward, backward] = [stored(there, rules, now), stored(back, rules, now)];
  const anchorIsA = relation.a_id === String(anchor.entity._id);
  const set = { a_to_b: anchorIsA ? forward : backward, b_to_a: anchorIsA ? backward : forward, matching_topics: there.matching_topics };
  await StrategicRelationModel.updateOne({ _id: relation._id }, { $set: set });
  return { relation: { ...relation, ...set }, forward };
}

/** The score this anchor gives the other side of a connection. */
export const scoreFrom = (relation: Pick<StrategicRelationDoc, 'a_id' | 'a_to_b' | 'b_to_a'>, anchorId: string): StoredCompatibility | null =>
  (relation.a_id === anchorId ? relation.a_to_b : relation.b_to_a) ?? null;

export const relationBetween = (one: StrategicEntityDoc, two: StrategicEntityDoc) =>
  StrategicRelationModel.findOne({ pair_key: pairOf(String(one._id), String(two._id)).pair_key }).lean<StrategicRelationDoc>();

/** True when a known number breaks the limit. An unknown one never does: it is shown as missing evidence. */
const outside = (value: number | null, min: number | null | undefined, max: number | null | undefined) =>
  value !== null && ((typeof min === 'number' && value < min) || (typeof max === 'number' && value > max));

/** Does a scored target meet everything the research asked for? */
export function meetsConfig(target: StrategicProfile, compatibility: number, config: StrategicConfig): boolean {
  const { entity } = target;
  if (typeof config.min_quality_score === 'number' && (entity.quality_score ?? -1) < config.min_quality_score) return false;
  if (typeof config.min_compatibility_score === 'number' && compatibility < config.min_compatibility_score) return false;
  if (config.require_contact && !hasContact(target)) return false;
  if (config.require_events && completedEvents(target) === 0) return false;
  if (target.type === 'VENUE' && outside(capacityOf(target).max, config.min_capacity, config.max_capacity)) return false;
  const pricing = pricingOf(target);
  return !outside(target.type === 'VENUE' ? (pricing.per_person_price ?? pricing.session_cost) : pricing.ticket_price, null, config.max_price);
}
