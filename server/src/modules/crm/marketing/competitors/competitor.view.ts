import type { CompetitorBusinessDoc, CompetitorContext, CompetitorDoc, CompetitorItemDoc, CompetitorSourceDoc } from './competitor.model';
import type { CompetitorAnalysisDoc, CompetitorCandidateDoc, CompetitorSearchDoc, CompetitorSuggestionDoc } from './competitor.results.model';
import { storedMetrics } from './competitor.score';
import { DIMENSIONS, isHeld, profileOf, type DimensionWeights, type ReadProfile } from './competitor.types';

/** Stored rows as the GraphQL types read them: every non-null field gets a value, whatever the row was saved with. */

export const iso = (value: Date | string | null | undefined): string | null => (value ? new Date(value).toISOString() : null);

const weightsView = (weights: unknown): DimensionWeights | null => {
  if (!weights) return null;
  const stored = weights as Partial<DimensionWeights>;
  return Object.fromEntries(DIMENSIONS.map((key) => [key, stored[key] ?? 0])) as DimensionWeights;
};

/** Weights as a list, so a new dimension never breaks an older console. */
export const weightList = (weights: DimensionWeights) => DIMENSIONS.map((key) => ({ key, weight: weights[key] }));

export const businessView = (doc: CompetitorBusinessDoc) => {
  const weights = weightsView(doc.weights);
  return {
    id: String(doc._id),
    name: doc.name,
    description: doc.description ?? '',
    keywords: doc.keywords ?? [],
    cities: doc.cities ?? [],
    weights: weights ? weightList(weights) : null,
    is_active: doc.is_active !== false,
    syncing: isHeld(doc.sync_lock_until),
    comparing: isHeld(doc.analysis_lock_until),
    analysis_error: doc.analysis_error ?? '',
    last_synced_at: iso(doc.last_synced_at),
    last_analysis_at: iso(doc.last_analysis_at),
    next_analysis_at: iso(doc.next_analysis_at),
  };
};

const contextView = (context: CompetitorContext | null | undefined) =>
  context?.summary
    ? {
        summary: context.summary,
        positioning: context.positioning ?? '',
        audience: context.audience ?? '',
        offers: context.offers ?? [],
        pricing: context.pricing ?? '',
        content_themes: context.content_themes ?? [],
        tone: context.tone ?? '',
        strengths: context.strengths ?? [],
        weaknesses: context.weaknesses ?? [],
        recent_moves: context.recent_moves ?? [],
        updated_at: iso(context.updated_at),
      }
    : null;

export const competitorView = (doc: CompetitorDoc) => ({
  id: String(doc._id),
  name: doc.name,
  description: doc.description ?? '',
  notes: doc.notes ?? '',
  city: doc.city ?? '',
  logo_url: doc.logo_url ?? '',
  business_ids: doc.business_ids ?? [],
  status: doc.status ?? 'ACTIVE',
  origin: doc.origin ?? 'MANUAL',
  context: contextView(doc.context),
  context_error: doc.context_error ?? '',
  source_count: doc.source_count ?? 0,
  failing_sources: doc.failing_sources ?? 0,
  last_score: doc.last_score ?? null,
  syncing: isHeld(doc.sync_lock_until),
  last_synced_at: iso(doc.last_synced_at),
  created_at: iso(doc.created_at),
});

export const sourceView = (doc: CompetitorSourceDoc) => ({
  id: String(doc._id),
  owner: doc.owner,
  owner_id: doc.owner_id,
  kind: doc.kind,
  url: doc.url ?? '',
  handle: doc.handle ?? '',
  label: doc.label ?? '',
  origin: doc.origin ?? 'MANUAL',
  is_active: doc.is_active !== false,
  status: doc.status ?? 'NEW',
  read_by: doc.read_by ?? null,
  message: doc.message ?? '',
  profile: profileOf((doc.profile ?? {}) as Partial<ReadProfile>),
  metrics: storedMetrics(doc.metrics),
  checks: Object.entries((doc.facts ?? {}) as Record<string, boolean>).map(([key, passed]) => ({ key, passed: passed === true })),
  last_synced_at: iso(doc.last_synced_at),
  next_sync_at: iso(doc.next_sync_at),
});

export const itemView = (doc: CompetitorItemDoc, ownerName: string) => ({
  id: String(doc._id),
  owner: doc.owner,
  owner_id: doc.owner_id,
  owner_name: ownerName,
  source_kind: doc.source_kind,
  kind: doc.kind,
  title: doc.title ?? '',
  text: doc.text ?? '',
  url: doc.url ?? '',
  media_type: doc.media_type ?? '',
  published_at: iso(doc.published_at),
  likes: doc.likes ?? null,
  comments: doc.comments ?? null,
  views: doc.views ?? null,
  hashtags: doc.hashtags ?? [],
  first_seen_at: iso(doc.first_seen_at),
});

const evidenceView = (list: readonly { label?: string | null; url?: string | null }[] | null | undefined) =>
  (list ?? []).map((entry) => ({ label: entry.label ?? '', url: entry.url ?? '' }));

export const analysisView = (doc: CompetitorAnalysisDoc) => ({
  id: String(doc._id),
  business_id: doc.business_id,
  headline: doc.headline ?? '',
  summary: doc.summary ?? '',
  points: (doc.points ?? []).map((point) => ({
    area: point.area ?? 'OTHER',
    title: point.title ?? '',
    competitors_do: point.competitors_do ?? '',
    we_do: point.we_do ?? '',
    gap: point.gap ?? '',
    recommendation: point.recommendation ?? '',
    impact: point.impact ?? 'MEDIUM',
    competitor_ids: point.competitor_ids ?? [],
    evidence: evidenceView(point.evidence),
  })),
  strengths: doc.strengths ?? [],
  weaknesses: doc.weaknesses ?? [],
  opportunities: doc.opportunities ?? [],
  threats: doc.threats ?? [],
  own_score: doc.own_score ?? null,
  scores: (doc.scores ?? []).map((score) => ({ owner_id: score.owner_id ?? '', name: score.name ?? '', overall: score.overall ?? null })),
  suggestion_count: doc.suggestion_count ?? 0,
  run_id: doc.run_id ?? '',
  created_at: iso(doc.created_at),
});

export const suggestionView = (doc: CompetitorSuggestionDoc, names: { business: string; competitors: string[]; assignee: string }) => ({
  id: String(doc._id),
  business_id: doc.business_id,
  business_name: names.business,
  title: doc.title,
  detail: doc.detail ?? '',
  why: doc.why ?? '',
  area: doc.area ?? 'OTHER',
  impact: doc.impact ?? 'MEDIUM',
  effort: doc.effort ?? 'MEDIUM',
  status: doc.status ?? 'NEW',
  origin: doc.origin ?? 'FOUND',
  competitor_ids: doc.competitor_ids ?? [],
  competitor_names: names.competitors,
  evidence: evidenceView(doc.evidence),
  assignee_id: doc.assignee_id || null,
  assignee_name: names.assignee,
  due_at: iso(doc.due_at),
  note: doc.note ?? '',
  times_suggested: doc.times_suggested ?? 1,
  last_suggested_at: iso(doc.last_suggested_at),
  done_at: iso(doc.done_at),
  created_at: iso(doc.created_at),
});

export const candidateView = (doc: CompetitorCandidateDoc) => ({
  id: String(doc._id),
  business_id: doc.business_id,
  name: doc.name,
  website: doc.website ?? '',
  links: doc.links ?? [],
  city: doc.city ?? '',
  why: doc.why ?? '',
  fit_score: doc.fit_score ?? null,
  snippet: doc.snippet ?? '',
  status: doc.status ?? 'NEW',
  competitor_id: doc.competitor_id || null,
  created_at: iso(doc.created_at),
});

export const searchView = (doc: CompetitorSearchDoc) => ({
  id: String(doc._id),
  business_id: doc.business_id,
  brief: doc.brief ?? '',
  queries: doc.queries ?? [],
  status: doc.status,
  found: doc.found ?? 0,
  added: doc.added ?? 0,
  error: doc.error ?? '',
  created_at: iso(doc.created_at),
  finished_at: iso(doc.finished_at),
});
