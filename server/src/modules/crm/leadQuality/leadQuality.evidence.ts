import type { EvidenceStatus } from './leadQuality.rules';

/**
 * Where a piece of evidence came from and how sure it is — stored beside each
 * decision so every awarded point traces back to its source.
 *
 *  - API_METRIC: a number the network returned (followers, a post's date).
 *  - RULES: a deterministic reading of public text (a caption saying "join us").
 *  - DATABASE: Duncit's own records (CRM uniqueness, the Email Verifier).
 *  - WEB: a page or listing read live (website, Google Maps).
 *  - MANUAL: a person's decision.
 */
export const EVIDENCE_METHODS = ['API_METRIC', 'RULES', 'DATABASE', 'WEB', 'MANUAL'] as const;
export type EvidenceMethod = (typeof EVIDENCE_METHODS)[number];

export const EVIDENCE_CONFIDENCE = ['HIGH', 'MEDIUM', 'LOW'] as const;
export type EvidenceConfidence = (typeof EVIDENCE_CONFIDENCE)[number];

export interface ObservedMetric {
  key: string;
  value: string;
}

export interface EvidenceMeta {
  provider: string;
  method: EvidenceMethod;
  confidence: EvidenceConfidence;
  observed: ObservedMetric[];
  /** Further links behind the decision (post permalinks), beyond the main source_url. */
  sources: string[];
  /** When the source itself was published (the newest post the decision rests on). */
  source_published_at: string | null;
  engine_version: string;
}

/** What an automatic check concluded about one item. */
export interface CheckOutcome {
  status: EvidenceStatus;
  evidence: string;
  source_url: string;
  meta?: EvidenceMeta;
}

const MAX_SOURCES = 5;

/** Observed metrics as key/value strings, leaving out unknown values so "unavailable" is never shown as a number. */
export function observed(values: Record<string, number | string | boolean | null | undefined>): ObservedMetric[] {
  return Object.entries(values)
    .filter(([, value]) => value !== null && value !== undefined && value !== '')
    .map(([key, value]) => ({ key, value: String(value) }));
}

export const firstSources = (urls: readonly string[]): string[] => [...new Set(urls.filter(Boolean))].slice(0, MAX_SOURCES);
