/** Marketing › Competitors, as the API names it. A null figure is "not measured", never 0. */

export const SOURCE_KINDS = [
  'INSTAGRAM',
  'YOUTUBE',
  'WEBSITE',
  'FACEBOOK',
  'THREADS',
  'X',
  'LINKEDIN',
  'PINTEREST',
  'TELEGRAM',
  'WHATSAPP_GROUP',
  'GOOGLE_PLACE',
  'PLAY_STORE',
  'APP_STORE',
  'REFERENCE',
] as const;
export type SourceKind = (typeof SOURCE_KINDS)[number];

export const DIMENSIONS = ['REACH', 'ENGAGEMENT', 'ACTIVITY', 'GROWTH', 'CONTENT', 'WEB', 'REPUTATION', 'COMMUNITY'] as const;
export type Dimension = (typeof DIMENSIONS)[number];

export const COMPETITOR_STATUSES = ['ACTIVE', 'PAUSED', 'ARCHIVED'] as const;
export type CompetitorStatus = (typeof COMPETITOR_STATUSES)[number];

export const SOURCE_STATUSES = ['NEW', 'OK', 'PARTIAL', 'UNREADABLE', 'FAILED'] as const;
export type SourceStatus = (typeof SOURCE_STATUSES)[number];

export const READ_WAYS = ['OFFICIAL_API', 'CONNECTED_ACCOUNT', 'PUBLIC_PAGE', 'WEB_SEARCH', 'WHATSAPP'] as const;
export type ReadWay = (typeof READ_WAYS)[number];

export const ITEM_KINDS = ['POST', 'VIDEO', 'PAGE', 'MESSAGE', 'RESULT'] as const;
export type ItemKind = (typeof ITEM_KINDS)[number];

export const AREAS = ['CONTENT', 'ADS', 'OFFER', 'PRODUCT', 'COMMUNITY', 'PARTNERSHIP', 'WEBSITE', 'SEO', 'REPUTATION', 'OTHER'] as const;
export type Area = (typeof AREAS)[number];

export const LEVELS = ['LOW', 'MEDIUM', 'HIGH'] as const;
export type Level = (typeof LEVELS)[number];

export const SUGGESTION_STATUSES = ['NEW', 'PLANNED', 'IN_PROGRESS', 'DONE', 'DISMISSED'] as const;
export type SuggestionStatus = (typeof SUGGESTION_STATUSES)[number];

export const CANDIDATE_STATUSES = ['NEW', 'ADDED', 'DISMISSED'] as const;
export type CandidateStatus = (typeof CANDIDATE_STATUSES)[number];

export type Owner = 'COMPETITOR' | 'OWN';
export type Origin = 'MANUAL' | 'FOUND';

export interface WeightRow {
  key: Dimension;
  weight: number;
}

export interface Business {
  id: string;
  name: string;
  description: string;
  keywords: string[];
  cities: string[];
  weights: WeightRow[] | null;
  is_active: boolean;
  syncing: boolean;
  comparing: boolean;
  analysis_error: string;
  last_synced_at: string | null;
  last_analysis_at: string | null;
  next_analysis_at: string | null;
}

export interface CompetitorContext {
  summary: string;
  positioning: string;
  audience: string;
  offers: string[];
  pricing: string;
  content_themes: string[];
  tone: string;
  strengths: string[];
  weaknesses: string[];
  recent_moves: string[];
  updated_at: string | null;
}

export interface Competitor {
  id: string;
  name: string;
  description: string;
  notes: string;
  city: string;
  logo_url: string;
  business_ids: string[];
  status: CompetitorStatus;
  origin: Origin;
  context: CompetitorContext | null;
  context_error: string;
  source_count: number;
  failing_sources: number;
  last_score: number | null;
  syncing: boolean;
  last_synced_at: string | null;
  created_at: string | null;
}

/** A row of the competitors table: the list asks for less than the page. */
export type CompetitorRow = Pick<
  Competitor,
  'id' | 'name' | 'city' | 'logo_url' | 'business_ids' | 'status' | 'origin' | 'source_count' | 'failing_sources' | 'last_score' | 'syncing' | 'last_synced_at' | 'created_at'
>;

export const METRIC_KEYS = [
  'followers',
  'posts_total',
  'posts_per_week',
  'days_since_last_post',
  'engagement_rate_pct',
  'avg_likes',
  'avg_comments',
  'avg_views',
  'video_share_pct',
  'rating',
  'rating_count',
  'members',
  'messages_per_week',
  'pages',
  'web_score',
] as const;
export type MetricKey = (typeof METRIC_KEYS)[number];
export type SourceMetrics = Record<MetricKey, number | null>;

export interface SourceCheck {
  key: string;
  passed: boolean;
}

export interface Source {
  id: string;
  owner: Owner;
  owner_id: string;
  kind: SourceKind;
  url: string;
  handle: string;
  label: string;
  origin: Origin;
  is_active: boolean;
  status: SourceStatus;
  read_by: ReadWay | null;
  message: string;
  profile: { name: string; bio: string };
  metrics: SourceMetrics;
  checks: SourceCheck[];
  last_synced_at: string | null;
  next_sync_at: string | null;
}

export interface Item {
  id: string;
  owner: Owner;
  owner_name: string;
  source_kind: SourceKind;
  kind: ItemKind;
  title: string;
  text: string;
  url: string;
  published_at: string | null;
  likes: number | null;
  comments: number | null;
  views: number | null;
}

export interface DimensionScore {
  key: Dimension;
  score: number | null;
  weight: number;
}

export interface SubjectMetrics {
  followers: number | null;
  followers_change_pct: number | null;
  engagement_rate_pct: number | null;
  posts_per_week: number | null;
}

export interface Ranked {
  owner: Owner;
  owner_id: string;
  name: string;
  overall: number | null;
  rank: number | null;
  coverage_pct: number;
  dimensions: DimensionScore[];
  metrics: SubjectMetrics;
}

export interface DimensionGap {
  key: Dimension;
  own: number | null;
  average: number | null;
  best: number | null;
  best_name: string;
}

export interface BusinessRow {
  id: string;
  name: string;
  competitors: number;
  own_score: number | null;
  own_rank: number | null;
  ranked: number;
  average_score: number | null;
  best_score: number | null;
  best_name: string;
  open_suggestions: number;
}

export interface Evidence {
  label: string;
  url: string;
}

export interface Point {
  area: Area;
  title: string;
  competitors_do: string;
  we_do: string;
  gap: string;
  recommendation: string;
  impact: Level;
  competitor_ids: string[];
  evidence: Evidence[];
}

export interface Analysis {
  id: string;
  headline: string;
  summary: string;
  points: Point[];
  strengths: string[];
  weaknesses: string[];
  opportunities: string[];
  threats: string[];
  own_score: number | null;
  suggestion_count: number;
  created_at: string | null;
}

export interface Dashboard {
  business: Pick<Business, 'id' | 'name' | 'syncing' | 'last_synced_at'> | null;
  businesses: BusinessRow[];
  totals: { competitors: number; sources: number; failing_sources: number; new_items: number; candidates: number; open_suggestions: number };
  ranking: Ranked[];
  dimensions: DimensionGap[];
  score_trend: { days: string[]; own: (number | null)[]; best: (number | null)[]; average: (number | null)[] };
  audience_trend: { days: string[]; own: (number | null)[]; competitors: (number | null)[] };
  audience: { owner: Owner; owner_id: string; name: string; followers: number; share_pct: number }[];
  source_kinds: { kind: SourceKind; count: number }[];
  top_items: Item[];
  latest_analysis: Pick<Analysis, 'id' | 'headline' | 'summary' | 'created_at'> | null;
}

export interface Comparison {
  business: Business;
  weights: WeightRow[];
  subjects: Ranked[];
  dimensions: DimensionGap[];
  history: Analysis[];
}

export interface BusinessScore {
  business_id: string;
  business_name: string;
  overall: number | null;
  rank: number | null;
  ranked: number;
  coverage_pct: number;
  own_score: number | null;
  dimensions: DimensionScore[];
}

export interface Detail {
  competitor: Competitor;
  sources: Source[];
  scores: BusinessScore[];
  audience_trend: { days: string[]; followers: (number | null)[] };
}

export interface Suggestion {
  id: string;
  business_id: string;
  business_name: string;
  title: string;
  detail: string;
  why: string;
  area: Area;
  impact: Level;
  effort: Level;
  status: SuggestionStatus;
  origin: Origin;
  competitor_names: string[];
  evidence: Evidence[];
  assignee_id: string | null;
  assignee_name: string;
  due_at: string | null;
  note: string;
  times_suggested: number;
  created_at: string | null;
}

export interface Candidate {
  id: string;
  name: string;
  website: string;
  links: string[];
  city: string;
  why: string;
  fit_score: number | null;
  status: CandidateStatus;
  created_at: string | null;
}

export interface Search {
  id: string;
  brief: string;
  status: 'RUNNING' | 'DONE' | 'FAILED';
  found: number;
  added: number;
  error: string;
  created_at: string | null;
}

export const NUMBER_SETTINGS = [
  'sync_every_hours',
  'posts_per_source',
  'pages_per_site',
  'messages_per_group',
  'retention_days',
  'analysis_every_days',
  'suggestions_per_analysis',
  'discovery_every_days',
  'candidates_per_search',
] as const;
export type NumberSetting = (typeof NUMBER_SETTINGS)[number];

export const SWITCH_SETTINGS = ['sync_enabled', 'read_whatsapp', 'auto_attach_links', 'analysis_enabled', 'discovery_enabled', 'intel_index', 'intel_own_knowledge'] as const;
export type SwitchSetting = (typeof SWITCH_SETTINGS)[number];

export type Settings = Record<NumberSetting, number> &
  Record<SwitchSetting, boolean> & {
    weights: WeightRow[];
    search_ready: boolean;
    instagram_ready: boolean;
    youtube_ready: boolean;
    whatsapp_ready: boolean;
    intel_documents: number;
  };

export interface WhatsappGroup {
  jid: string;
  name: string;
  members: number;
}

export interface OwnAccount {
  id: string;
  platform: SourceKind;
  name: string;
  handle: string;
  followers: number;
}
