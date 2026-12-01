import type { SocialPublishStatus } from '../../publish.queries';
import type { PlannerPost } from '../planner';

/** What a post's quality can be narrowed to. */
export const QUALITY_FILTERS = ['UNCHECKED', 'LOW', 'GOOD', 'STALE'] as const;
export type QualityFilter = (typeof QUALITY_FILTERS)[number];

export const QUALITY_FILTER_LABEL: Record<QualityFilter, string> = {
  UNCHECKED: 'marketing.planner.qualityUnchecked',
  LOW: 'marketing.planner.qualityLow',
  GOOD: 'marketing.planner.qualityGood',
  STALE: 'marketing.planner.qualityStale',
};

export const STATUS_FILTERS: readonly SocialPublishStatus[] = ['DRAFT', 'PENDING_APPROVAL', 'SCHEDULED', 'PUBLISHING', 'PUBLISHED', 'PARTIAL', 'FAILED'];

/** What narrows the calendar and its lists; null or '' for no narrowing. */
export interface PlannerFilters {
  status: SocialPublishStatus | null;
  label: string | null;
  quality: QualityFilter | null;
  search: string;
}

/** Nothing but these values is a filter: a hand-typed address narrows by nothing. */
export const oneOfList = <T extends string>(list: readonly T[], value: string | null): T | null => list.find((item) => item === value) ?? null;

export const isNarrowed = (filters: PlannerFilters): boolean => Boolean(filters.status || filters.label || filters.quality || filters.search.trim());

const QUALITY_TEST: Record<QualityFilter, (post: Pick<PlannerPost, 'quality'>, minScore: number) => boolean> = {
  UNCHECKED: (post) => post.quality === null,
  LOW: (post, minScore) => post.quality !== null && post.quality.score < minScore,
  GOOD: (post, minScore) => post.quality !== null && post.quality.score >= minScore,
  STALE: (post) => post.quality?.stale === true,
};

const sameText = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/** Whether a post passes every filter that is set. */
export function passes(post: PlannerPost, filters: PlannerFilters, minScore: number): boolean {
  const { status, label, quality } = filters;
  const search = filters.search.trim().toLowerCase();
  if (status && post.status !== status) return false;
  if (label && !post.labels.some((own) => sameText(own, label))) return false;
  if (quality && !QUALITY_TEST[quality](post, minScore)) return false;
  return post.text.toLowerCase().includes(search);
}
