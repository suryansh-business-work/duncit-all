import { capacityShare, categoryShare, eventsShare, proximityShare, round1, sharedTopics, type Share, type SideFacts } from '@modules/crm/strategic/strategic.compatibility';
import type { StrategicOnboardingStatus } from '@modules/crm/strategic/strategic.constants';
import type { StageOutcome } from '@modules/crm/leadStage/leadStage.rules';

/**
 * How well a nearby record suits the one at the centre, out of 100, by fixed
 * rules: the same inputs always give the same score, and every point is shown
 * with its reason. No model is asked. A fact nobody recorded earns nothing and
 * is marked as unknown.
 *
 * Pure.
 */

/** Out of 100. Changing a weight or a rule means raising RULES_VERSION, so an old score names the rules that made it. */
export const RULE_WEIGHTS = { category: 30, distance: 25, quality: 15, events: 10, capacity: 10, onboarding: 5, crm_status: 5 } as const;
export type RuleFactor = keyof typeof RULE_WEIGHTS;
export const RULE_FACTORS = Object.keys(RULE_WEIGHTS) as RuleFactor[];
export const RULES_VERSION = 1;

/** What the CRM and onboarding say of the record found. */
export interface Standing {
  quality_score: number | null;
  onboarding_status: StrategicOnboardingStatus;
  /** The outcome of the lead's stage; null when it is not a CRM lead. */
  outcome: StageOutcome | null;
}

export interface RuleResult {
  factor: RuleFactor;
  points: number;
  max: number;
  reason: string;
  detail: string;
  verified: boolean;
}

export interface RuleScore {
  score: number;
  breakdown: RuleResult[];
  rules_version: number;
}

const qualityShare = (score: number | null): Share =>
  score === null ? { share: 0, reason: 'QUALITY_UNKNOWN', verified: false } : { share: Math.min(Math.max(score, 0), 100) / 100, reason: 'QUALITY_SCORED', detail: String(Math.round(score)) };

const ONBOARDING_SHARE: Readonly<Record<StrategicOnboardingStatus, number>> = { ONBOARDED: 1, IN_PROGRESS: 0.6, NOT_ONBOARDED: 0.2 };
const STAGE_SHARE: Readonly<Record<StageOutcome, number>> = { WON: 1, OPEN: 0.6, LOST: 0 };

export function ruleScore(anchor: SideFacts, target: SideFacts, distanceKm: number, standing: Standing): RuleScore {
  const { quality_score, onboarding_status, outcome } = standing;
  const shares: Record<RuleFactor, Share> = {
    category: categoryShare(anchor, target, sharedTopics(anchor, target)),
    distance: proximityShare(distanceKm, anchor, target),
    quality: qualityShare(quality_score),
    events: eventsShare(target),
    capacity: capacityShare(anchor, target),
    onboarding: { share: ONBOARDING_SHARE[onboarding_status], reason: onboarding_status },
    crm_status: outcome ? { share: STAGE_SHARE[outcome], reason: `STAGE_${outcome}` } : { share: 0, reason: 'STAGE_NONE', verified: false },
  };
  const breakdown = RULE_FACTORS.map((factor): RuleResult => {
    const { share, reason, detail = '', verified = true } = shares[factor];
    return { factor, points: round1(share * RULE_WEIGHTS[factor]), max: RULE_WEIGHTS[factor], reason, detail, verified };
  });
  return { score: Math.round(breakdown.reduce((sum, row) => sum + row.points, 0)), breakdown, rules_version: RULES_VERSION };
}
