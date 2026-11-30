import { isOwnEvent, isTicketed, postSignals, profileSignals, type ContentVocabulary } from './socialIntel.content';
import { engagementMetrics } from './socialIntel.engagement';
import { SOCIAL_INTEL_ENGINE_VERSION, type IntelAnalysis, type IntelLeadContext, type IntelLookup, type IntelTotals, type PostSignals } from './socialIntel.types';

/**
 * A lookup read for one lead: every post through the content rules, the
 * profile through the bio rules, engagement from the counts, and the totals
 * the checks compare against thresholds. Pure and cheap, so it is worked out
 * on every read rather than stored — a rule change applies to the next read.
 */

export interface AnalysisSettings extends ContentVocabulary {
  anomaly_rate_pct: number;
}

export function totalsOf(posts: readonly PostSignals[]): IntelTotals {
  const count = (test: (post: PostSignals) => boolean) => posts.filter(test).length;
  return {
    posts: posts.length,
    event_posts: count((p) => p.event),
    organizer_event_posts: count(isOwnEvent),
    ticketed_organizer_posts: count(isTicketed),
    promotion_posts: count((p) => p.event && p.role === 'PROMOTION'),
    sponsored_posts: count((p) => p.role === 'SPONSORED'),
    city_posts: count((p) => p.city_match),
    city_hashtag_posts: count((p) => p.city_hashtag),
    collaboration_posts: count((p) => p.collaboration),
  };
}

/** Null when the lookup has no profile to analyse. */
export function analyzeLookup(lookup: IntelLookup, lead: Omit<IntelLeadContext, 'username'>, settings: AnalysisSettings, now: Date): IntelAnalysis | null {
  const profile = lookup.profile;
  if (!profile) return null;
  const context: IntelLeadContext = { username: profile.username, city: lead.city, area: lead.area };
  const posts = lookup.media.map((media) => postSignals(media, context, settings));
  return {
    posts,
    profile: profileSignals(profile, context, settings),
    engagement: engagementMetrics(lookup.media, {
      now,
      followers: profile.followers,
      media_count: profile.media_count,
      anomaly_rate_pct: settings.anomaly_rate_pct,
    }),
    totals: totalsOf(posts),
    engine_version: SOCIAL_INTEL_ENGINE_VERSION,
  };
}
