/** @duncit/venue-smart/insights — the Reports page: visitors and table use over a period. */
export { default as VenueSmartInsights, type VenueSmartInsightsProps } from './VenueSmartInsights';
export type { PeriodDateField } from './forms/custom-period';
// The period and its picker, for a dashboard that reads over the same periods.
export { default as PeriodPicker } from './PeriodPicker';
export { DEFAULT_INSIGHT_PERIOD, type InsightWindow } from './insightWindow';
export { useInsightWindow } from './useInsightWindow';
