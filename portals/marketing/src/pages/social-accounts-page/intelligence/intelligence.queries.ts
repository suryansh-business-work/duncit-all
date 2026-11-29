import { gql } from '@apollo/client';
import type {
  SocialIntelHealth as GqlHealth,
  SocialIntelSettings as GqlSettings,
  SocialIntelSettingsInput as GqlSettingsInput,
  SocialProfileIntelligence as GqlIntelligence,
} from '@duncit/gql-types';

/**
 * Marketing › Social › Social Intelligence: look a public Instagram business
 * or creator profile up, see how Business Discovery reads have gone, and the
 * settings the reads follow.
 */

export type SocialIntelligence = GqlIntelligence;
export type SocialIntelHealth = GqlHealth;
export type SocialIntelSettings = GqlSettings;
export type SocialIntelSettingsInput = GqlSettingsInput;
export type SocialIntelPostFilter = 'ALL' | 'EVENTS' | 'OWN_EVENTS' | 'PROMOTIONS';

export const SOCIAL_PROFILE_INTELLIGENCE = gql`
  query MarketingSocialProfileIntelligence(
    $username: String!
    $city: String
    $area: String
    $refresh: Boolean
    $post_filter: SocialIntelPostFilter
    $post_page: Int
    $post_page_size: Int
  ) {
    marketingSocialProfileIntelligence(
      username: $username
      city: $city
      area: $area
      refresh: $refresh
      post_filter: $post_filter
      post_page: $post_page
      post_page_size: $post_page_size
    ) {
      username
      status
      fetched_at
      from_cache
      stale
      fields_unavailable
      via_account { handle provider }
      profile { username name biography website followers follows media_count }
      diagnostics { code message meta_code meta_subcode trace_id retryable }
      engagement {
        sample_size with_likes avg_likes avg_comments median_likes median_comments engagement_rate_pct
        posts_last_30_days posts_last_90_days posts_per_week days_since_last_post consistency anomalies
      }
      totals { posts event_posts organizer_event_posts ticketed_organizer_posts promotion_posts collaboration_posts city_posts }
      findings { signal status kind summary source_urls }
      post_total
      post_page
      post_page_size
      posts { media_id permalink timestamp media_type excerpt hashtags event role role_cues timing city_match like_count comments_count }
    }
  }
`;

export const SOCIAL_INTEL_HEALTH = gql`
  query MarketingSocialIntelHealth($days: Int) {
    marketingSocialIntelHealth(days: $days) {
      reader_account_id
      accounts { id platform provider handle name status health_ok health_message health_checked_at token_expires_at missing_permissions scopes_known reads_profiles }
      days { day requests ok not_readable cache_hits }
      requests
      ok
      not_readable
      cache_hits
      errors { code count }
      success_rate_pct
      hourly_budget
      used_this_hour
      breaker_open
      breaker_open_until
      snapshots
    }
  }
`;

export const SOCIAL_INTEL_SETTINGS = gql`
  query MarketingSocialIntelSettings {
    marketingSocialIntelSettings { media_sample cache_hours hourly_request_budget anomaly_rate_pct evidence_valid_days booking_domains event_terms }
  }
`;

export const SAVE_SOCIAL_INTEL_SETTINGS = gql`
  mutation SaveMarketingSocialIntelSettings($input: SocialIntelSettingsInput!) {
    saveMarketingSocialIntelSettings(input: $input) { media_sample cache_hours hourly_request_budget anomaly_rate_pct evidence_valid_days booking_domains event_terms }
  }
`;
