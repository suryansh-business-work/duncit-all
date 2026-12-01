/**
 * The server's own limits (competitor.types.ts and competitor.settings.ts), stated
 * here as well so a person is told before they submit. The server refuses anything
 * outside them either way.
 */
export const LIMITS = {
  name: { min: 2, max: 80 },
  description: 1000,
  notes: 2000,
  keyword: 60,
  keywords: 30,
  city: 60,
  cities: 30,
  link: 500,
  links: 25,
  label: 80,
  brief: 500,
  title: { min: 3, max: 160 },
  detail: 2000,
} as const;

export const SETTING_LIMITS = {
  sync_every_hours: { min: 6, max: 168 },
  posts_per_source: { min: 5, max: 100 },
  pages_per_site: { min: 1, max: 30 },
  messages_per_group: { min: 20, max: 200 },
  retention_days: { min: 30, max: 730 },
  analysis_every_days: { min: 1, max: 30 },
  suggestions_per_analysis: { min: 3, max: 20 },
  discovery_every_days: { min: 7, max: 90 },
  candidates_per_search: { min: 5, max: 40 },
} as const;

export const WEIGHT_MAX = 100;
