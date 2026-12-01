import type { Translate } from '@duncit/shell';
import type { StatusColorMap } from '@duncit/ui';
import type { Area, CandidateStatus, CompetitorStatus, Dimension, ItemKind, Level, MetricKey, NumberSetting, ReadWay, Search, SourceKind, SourceStatus, SuggestionStatus, SwitchSetting } from './types';

/**
 * Every enum the Competitors pages draw, mapped to its Localization key. The keys
 * are written out in full, never assembled from the enum, so the translation
 * gate can see that each one is used.
 */

export const KIND_LABEL: Record<SourceKind, string> = {
  INSTAGRAM: 'marketing.competitors.kind.instagram',
  YOUTUBE: 'marketing.competitors.kind.youtube',
  WEBSITE: 'marketing.competitors.kind.website',
  FACEBOOK: 'marketing.competitors.kind.facebook',
  THREADS: 'marketing.competitors.kind.threads',
  X: 'marketing.competitors.kind.x',
  LINKEDIN: 'marketing.competitors.kind.linkedin',
  PINTEREST: 'marketing.competitors.kind.pinterest',
  TELEGRAM: 'marketing.competitors.kind.telegram',
  WHATSAPP_GROUP: 'marketing.competitors.kind.whatsappGroup',
  GOOGLE_PLACE: 'marketing.competitors.kind.googlePlace',
  PLAY_STORE: 'marketing.competitors.kind.playStore',
  APP_STORE: 'marketing.competitors.kind.appStore',
  REFERENCE: 'marketing.competitors.kind.reference',
};

export const DIMENSION_LABEL: Record<Dimension, string> = {
  REACH: 'marketing.competitors.dimension.reach',
  ENGAGEMENT: 'marketing.competitors.dimension.engagement',
  ACTIVITY: 'marketing.competitors.dimension.activity',
  GROWTH: 'marketing.competitors.dimension.growth',
  CONTENT: 'marketing.competitors.dimension.content',
  WEB: 'marketing.competitors.dimension.web',
  REPUTATION: 'marketing.competitors.dimension.reputation',
  COMMUNITY: 'marketing.competitors.dimension.community',
};

export const DIMENSION_HELP: Record<Dimension, string> = {
  REACH: 'marketing.competitors.dimension.reachHelp',
  ENGAGEMENT: 'marketing.competitors.dimension.engagementHelp',
  ACTIVITY: 'marketing.competitors.dimension.activityHelp',
  GROWTH: 'marketing.competitors.dimension.growthHelp',
  CONTENT: 'marketing.competitors.dimension.contentHelp',
  WEB: 'marketing.competitors.dimension.webHelp',
  REPUTATION: 'marketing.competitors.dimension.reputationHelp',
  COMMUNITY: 'marketing.competitors.dimension.communityHelp',
};

export const STATUS_LABEL: Record<CompetitorStatus, string> = {
  ACTIVE: 'marketing.competitors.status.active',
  PAUSED: 'marketing.competitors.status.paused',
  ARCHIVED: 'marketing.competitors.status.archived',
};

export const STATUS_COLORS: StatusColorMap = { ACTIVE: 'success', PAUSED: 'warning', ARCHIVED: 'default' };

export const SOURCE_STATUS_LABEL: Record<SourceStatus, string> = {
  NEW: 'marketing.competitors.sourceStatus.new',
  OK: 'marketing.competitors.sourceStatus.ok',
  PARTIAL: 'marketing.competitors.sourceStatus.partial',
  UNREADABLE: 'marketing.competitors.sourceStatus.unreadable',
  FAILED: 'marketing.competitors.sourceStatus.failed',
};

export const SOURCE_STATUS_COLORS: StatusColorMap = { NEW: 'info', OK: 'success', PARTIAL: 'warning', UNREADABLE: 'default', FAILED: 'error' };

export const READ_LABEL: Record<ReadWay, string> = {
  OFFICIAL_API: 'marketing.competitors.readBy.officialApi',
  CONNECTED_ACCOUNT: 'marketing.competitors.readBy.connectedAccount',
  PUBLIC_PAGE: 'marketing.competitors.readBy.publicPage',
  WEB_SEARCH: 'marketing.competitors.readBy.webSearch',
  WHATSAPP: 'marketing.competitors.readBy.whatsapp',
};

export const ITEM_LABEL: Record<ItemKind, string> = {
  POST: 'marketing.competitors.item.post',
  VIDEO: 'marketing.competitors.item.video',
  PAGE: 'marketing.competitors.item.page',
  MESSAGE: 'marketing.competitors.item.message',
  RESULT: 'marketing.competitors.item.result',
};

export const AREA_LABEL: Record<Area, string> = {
  CONTENT: 'marketing.competitors.area.content',
  ADS: 'marketing.competitors.area.ads',
  OFFER: 'marketing.competitors.area.offer',
  PRODUCT: 'marketing.competitors.area.product',
  COMMUNITY: 'marketing.competitors.area.community',
  PARTNERSHIP: 'marketing.competitors.area.partnership',
  WEBSITE: 'marketing.competitors.area.website',
  SEO: 'marketing.competitors.area.seo',
  REPUTATION: 'marketing.competitors.area.reputation',
  OTHER: 'marketing.competitors.area.other',
};

export const LEVEL_LABEL: Record<Level, string> = {
  LOW: 'marketing.competitors.level.low',
  MEDIUM: 'marketing.competitors.level.medium',
  HIGH: 'marketing.competitors.level.high',
};

export const IMPACT_COLORS: StatusColorMap = { LOW: 'default', MEDIUM: 'info', HIGH: 'success' };

export const SUGGESTION_LABEL: Record<SuggestionStatus, string> = {
  NEW: 'marketing.competitors.suggestionStatus.new',
  PLANNED: 'marketing.competitors.suggestionStatus.planned',
  IN_PROGRESS: 'marketing.competitors.suggestionStatus.inProgress',
  DONE: 'marketing.competitors.suggestionStatus.done',
  DISMISSED: 'marketing.competitors.suggestionStatus.dismissed',
};

export const SUGGESTION_COLORS: StatusColorMap = { NEW: 'default', PLANNED: 'info', IN_PROGRESS: 'warning', DONE: 'success', DISMISSED: 'default' };

export const CANDIDATE_LABEL: Record<CandidateStatus, string> = {
  NEW: 'marketing.competitors.candidateStatus.new',
  ADDED: 'marketing.competitors.candidateStatus.added',
  DISMISSED: 'marketing.competitors.candidateStatus.dismissed',
};

export const CANDIDATE_COLORS: StatusColorMap = { NEW: 'info', ADDED: 'success', DISMISSED: 'default' };

export const SEARCH_LABEL: Record<Search['status'], string> = {
  RUNNING: 'marketing.competitors.searchStatus.running',
  DONE: 'marketing.competitors.searchStatus.done',
  FAILED: 'marketing.competitors.searchStatus.failed',
};

export const SEARCH_COLORS: StatusColorMap = { RUNNING: 'info', DONE: 'success', FAILED: 'error' };

export const METRIC_LABEL: Record<MetricKey, string> = {
  followers: 'marketing.competitors.metric.followers',
  posts_total: 'marketing.competitors.metric.postsTotal',
  posts_per_week: 'marketing.competitors.metric.postsPerWeek',
  days_since_last_post: 'marketing.competitors.metric.daysSinceLastPost',
  engagement_rate_pct: 'marketing.competitors.metric.engagementRate',
  avg_likes: 'marketing.competitors.metric.avgLikes',
  avg_comments: 'marketing.competitors.metric.avgComments',
  avg_views: 'marketing.competitors.metric.avgViews',
  video_share_pct: 'marketing.competitors.metric.videoShare',
  rating: 'marketing.competitors.metric.rating',
  rating_count: 'marketing.competitors.metric.ratingCount',
  members: 'marketing.competitors.metric.members',
  messages_per_week: 'marketing.competitors.metric.messagesPerWeek',
  pages: 'marketing.competitors.metric.pages',
  web_score: 'marketing.competitors.metric.webScore',
};

/** The website checks the server names; one this console does not know is shown by its own name. */
export const CHECK_LABEL: Readonly<Record<string, string>> = {
  https: 'marketing.competitors.check.https',
  title: 'marketing.competitors.check.title',
  description: 'marketing.competitors.check.description',
  share_card: 'marketing.competitors.check.shareCard',
  mobile: 'marketing.competitors.check.mobile',
  canonical: 'marketing.competitors.check.canonical',
  structured_data: 'marketing.competitors.check.structuredData',
  sitemap: 'marketing.competitors.check.sitemap',
  app_links: 'marketing.competitors.check.appLinks',
  call_to_action: 'marketing.competitors.check.callToAction',
  pricing: 'marketing.competitors.check.pricing',
  blog: 'marketing.competitors.check.blog',
};

export const NUMBER_SETTING_LABEL: Record<NumberSetting, string> = {
  sync_every_hours: 'marketing.competitors.settings.syncEveryHours',
  posts_per_source: 'marketing.competitors.settings.postsPerSource',
  pages_per_site: 'marketing.competitors.settings.pagesPerSite',
  messages_per_group: 'marketing.competitors.settings.messagesPerGroup',
  retention_days: 'marketing.competitors.settings.retentionDays',
  analysis_every_days: 'marketing.competitors.settings.analysisEveryDays',
  suggestions_per_analysis: 'marketing.competitors.settings.suggestionsPerAnalysis',
  discovery_every_days: 'marketing.competitors.settings.discoveryEveryDays',
  candidates_per_search: 'marketing.competitors.settings.candidatesPerSearch',
};

export const SWITCH_SETTING_LABEL: Record<SwitchSetting, string> = {
  sync_enabled: 'marketing.competitors.settings.syncEnabled',
  read_whatsapp: 'marketing.competitors.settings.readWhatsapp',
  auto_attach_links: 'marketing.competitors.settings.autoAttachLinks',
  analysis_enabled: 'marketing.competitors.settings.analysisEnabled',
  discovery_enabled: 'marketing.competitors.settings.discoveryEnabled',
  intel_index: 'marketing.competitors.settings.intelIndex',
  intel_own_knowledge: 'marketing.competitors.settings.intelOwnKnowledge',
};

export const SWITCH_SETTING_HINT: Record<SwitchSetting, string> = {
  sync_enabled: 'marketing.competitors.settings.syncEnabledHint',
  read_whatsapp: 'marketing.competitors.settings.readWhatsappHint',
  auto_attach_links: 'marketing.competitors.settings.autoAttachLinksHint',
  analysis_enabled: 'marketing.competitors.settings.analysisEnabledHint',
  discovery_enabled: 'marketing.competitors.settings.discoveryEnabledHint',
  intel_index: 'marketing.competitors.settings.intelIndexHint',
  intel_own_knowledge: 'marketing.competitors.settings.intelOwnKnowledgeHint',
};

/** A list of enum values as the options of a select or a column filter. */
export const optionsOf = <T extends string>(values: readonly T[], labels: Readonly<Record<T, string>>, t: Translate) => values.map((value) => ({ value, label: t(labels[value]) }));
