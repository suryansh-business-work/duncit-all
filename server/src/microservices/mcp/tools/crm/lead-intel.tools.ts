import { GraphQLError, parse } from 'graphql';
import { z } from 'zod';
import { GATEWAY_ENDPOINT } from '../../mcp.constants';
import { defineTool } from '../define';
import { DATA_RULE, leadTypeSchema, runCrm } from './lead-tools.shared';

/**
 * Social Intelligence and verification diagnostics for CRM leads (Lead
 * Quality V2). All read-only: they run the console's own queries as the
 * signed-in person, so the same roles apply. Writes stay with the existing
 * tools — calculate_lead_quality_score (reverify one, deep: true for Deep
 * Verification), recalculate_lead_scores (bulk) and verify_lead_evidence.
 */

/** Gateway, CRM and Marketing: CRM staff verify leads, marketers look profiles up. */
export const INTEL_LISTING: readonly string[] = [GATEWAY_ENDPOINT, 'crm', 'marketing'];

const API_NOT_QUALITY = 'An API diagnostic (rate limit, expired token, missing permission, Meta outage) says nothing about the lead: never report it as poor quality.';

export const PROFILE_INTELLIGENCE = parse(/* GraphQL */ `
  query McpSocialProfileIntelligence(
    $username: String!
    $city: String
    $area: String
    $media_limit: Int
    $refresh: Boolean
    $post_filter: SocialIntelPostFilter
    $post_page: Int
    $post_page_size: Int
  ) {
    marketingSocialProfileIntelligence(
      username: $username
      city: $city
      area: $area
      media_limit: $media_limit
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
      engine_version
      profile {
        username
        name
        biography
        website
        followers
        follows
        media_count
      }
      diagnostics {
        code
        message
        meta_code
        meta_subcode
        trace_id
        retryable
      }
      engagement {
        sample_size
        with_likes
        with_comments
        avg_likes
        avg_comments
        median_likes
        median_comments
        engagement_rate_pct
        posts_last_30_days
        posts_last_90_days
        posts_per_week
        days_since_last_post
        covers_90_days
        consistency
        anomalies
      }
      totals {
        posts
        event_posts
        organizer_event_posts
        ticketed_organizer_posts
        promotion_posts
        sponsored_posts
        city_posts
        city_hashtag_posts
        collaboration_posts
      }
      profile_signals {
        bio_city_match
        bio_booking_links
        bio_emails
        bio_phones
      }
      findings {
        signal
        status
        kind
        summary
        source_urls
        confidence
      }
      post_total
      post_page
      post_page_size
      posts {
        permalink
        timestamp
        media_type
        excerpt
        hashtags
        mentions
        booking_links
        prices
        event
        role
        role_cues
        timing
        city_match
        collaboration
        like_count
        comments_count
      }
    }
  }
`);

export const getSocialProfileIntelligenceTool = defineTool({
  name: 'get_social_profile_intelligence',
  title: 'Get social profile intelligence',
  description: [
    '[Marketing · Read-only] Reads a public Instagram business or creator profile through Duncit\'s official Business Discovery connection and analyses it: profile (followers, posts, bio, website), recent media with captions, hashtags, mentions, booking links, prices and like/comment counts, engagement (averages, medians, rate, posting rhythm, anomalies), event evidence (which posts the account itself organised or co-hosted, which only promote another organiser) and findings.',
    'Covers recent media, engagement analysis and event evidence: page through posts with post_page/post_page_size, and narrow them with post_filter OWN_EVENTS, EVENTS or PROMOTIONS. Pass city (and area) to match captions and hashtags against a place. refresh asks Meta again instead of a recent cached read and spends a request.',
    'Every post has its permalink: quote it as the source. A null count means Meta did not send it, never zero. Followers are an audience, not community members. A phone number in a bio is a public contact, not proof of who the admin is.',
    'NOT_READABLE (Meta 110/2207013) means a personal or private account or a wrong username — never call a profile fake for it.',
    API_NOT_QUALITY,
    DATA_RULE,
  ].join(' '),
  category: 'marketing',
  listedOn: INTEL_LISTING,
  outward: true,
  schema: z
    .object({
      username: z.string().min(1).max(200).describe('Instagram username, @handle or profile link.'),
      city: z.string().max(80).optional(),
      area: z.string().max(80).optional().describe('Locality, e.g. Gomti Nagar.'),
      media_limit: z.number().int().min(1).max(100).optional().describe('Recent posts to read (default from Social Intelligence settings).'),
      refresh: z.boolean().default(false),
      post_filter: z.enum(['ALL', 'EVENTS', 'OWN_EVENTS', 'PROMOTIONS']).default('ALL'),
      post_page: z.number().int().min(1).max(100).default(1),
      post_page_size: z.number().int().min(1).max(50).default(10),
    })
    .strict(),
  run: (context, args) => runCrm(context, PROFILE_INTELLIGENCE, args, 'marketingSocialProfileIntelligence'),
});

export const DIAGNOSTICS = parse(/* GraphQL */ `
  query McpLeadVerificationDiagnostics($entity_type: CrmEntityType!, $lead_id: ID!) {
    crmLeadQuality(entity_type: $entity_type, lead_id: $lead_id) {
      lead_id
      lead_name
      stale
      completeness_pct
      intel_checked_at
      diagnostics {
        code
        message
        meta_code
        meta_subcode
        trace_id
        retryable
        at
      }
      findings {
        signal
        status
        kind
        summary
        source_urls
        confidence
        method
        related_checks
      }
      result {
        score
        potential_score
        qualification
        gates {
          name
          state
        }
        criteria {
          items {
            key
            name
            points
            status
            mandatory
            auto_check
            guidance
          }
        }
      }
      evidence {
        item_key
        status
        via
        provider
        method
        confidence
        source_url
        expires_at
        conflict
      }
    }
  }
`);

interface DiagnosticsData {
  lead_id: string;
  lead_name: string;
  stale: boolean;
  completeness_pct: number | null;
  intel_checked_at: string | null;
  diagnostics: Array<{ code: string; message: string; retryable: boolean }> | null;
  findings: Array<{ signal: string; status: string; summary: string; source_urls: string[]; related_checks: string[] }> | null;
  result: {
    score: number;
    potential_score: number;
    qualification: string;
    gates: Array<{ name: string; state: string }>;
    criteria: Array<{ items: Array<{ key: string; name: string; points: number; status: string; mandatory: boolean; auto_check: string; guidance: string }> }>;
  } | null;
  evidence: Array<{ item_key: string; status: string; via: string; source_url: string; expires_at: string | null; conflict: string | null }>;
}

/**
 * What is left to verify, item by item: pending or failed items (with points,
 * gate and how they are checked), the findings that could support each one,
 * evidence that has gone out of date, and decisions a check disagrees with.
 */
export function evidenceGaps(data: DiagnosticsData, now = new Date()) {
  const items = (data.result?.criteria ?? []).flatMap((c) => c.items);
  const findings = data.findings ?? [];
  const evidenceByKey = new Map(data.evidence.map((e) => [e.item_key, e]));
  const supportFor = (check: string) => findings.filter((f) => f.status !== 'NOT_FOUND' && f.related_checks.includes(check)).map((f) => f.summary);
  return {
    open_items: items
      .filter((item) => item.status !== 'VERIFIED')
      .map((item) => ({
        key: item.key,
        name: item.name,
        points: item.points,
        status: item.status,
        gate: item.mandatory,
        checked_by: item.auto_check,
        guidance: item.guidance,
        supporting_findings: item.auto_check === 'NONE' ? [] : supportFor(item.auto_check),
      })),
    out_of_date: data.evidence.filter((e) => e.expires_at && new Date(e.expires_at) < now).map((e) => ({ item_key: e.item_key, expired_at: e.expires_at, source_url: e.source_url })),
    conflicts: data.evidence.filter((e) => e.conflict).map((e) => ({ item_key: e.item_key, decision: e.status, by: e.via, conflict: e.conflict })),
    unchecked_by_model: findings.filter((f) => f.status !== 'NOT_FOUND').map((f) => ({ signal: f.signal, summary: f.summary, source_urls: f.source_urls })),
    has_evidence_for: [...evidenceByKey.keys()],
  };
}

export const getLeadVerificationDiagnosticsTool = defineTool({
  name: 'get_lead_verification_diagnostics',
  title: 'Get lead verification diagnostics',
  description: [
    '[CRM · Read-only] Why a lead\'s Lead Quality Score is what it is and what is left: the last external verification\'s diagnostics (API_RESTRICTED, PERMISSION_MISSING, TOKEN_EXPIRED, RATE_LIMITED, TEMPORARY_ERROR, INSUFFICIENT_EVIDENCE, CONFLICTING_EVIDENCE, UNVERIFIABLE_PROFILE, REAUTHORIZATION_REQUIRED), verification completeness, and the evidence gaps — every pending or failed item with its points, gate and how it is checked, the Instagram findings that could support it, evidence gone out of date, and person decisions an automatic check disagrees with.',
    'Read it before reverifying. Findings are leads for your research, not verification: record what you confirm with verify_lead_evidence and its source link.',
    API_NOT_QUALITY,
    DATA_RULE,
  ].join(' '),
  category: 'crm',
  listedOn: [GATEWAY_ENDPOINT, 'crm'],
  schema: z.object({ entity_type: leadTypeSchema, lead_id: z.string().min(1).max(64) }).strict(),
  async run(context, args) {
    const data = await runCrm<DiagnosticsData>(context, DIAGNOSTICS, args, 'crmLeadQuality');
    return {
      lead_id: data.lead_id,
      lead_name: data.lead_name,
      score: data.result?.score ?? null,
      potential_score: data.result?.potential_score ?? null,
      qualification: data.result?.qualification ?? null,
      completeness_pct: data.completeness_pct,
      stale: data.stale,
      intel_checked_at: data.intel_checked_at,
      gates: data.result?.gates ?? [],
      diagnostics: data.diagnostics ?? [],
      ...evidenceGaps(data),
    };
  },
});

const RESULT = `score classification_label qualification potential_score verified_items pending_items failed_items`;

export const PREVIEW_ONE = parse(/* GraphQL */ `
  query McpPreviewLeadQuality($entity_type: CrmEntityType!, $lead_id: ID!, $external: Boolean, $deep: Boolean, $use_draft: Boolean) {
    previewCrmLeadQuality(entity_type: $entity_type, lead_id: $lead_id, external: $external, deep: $deep, use_draft: $use_draft) {
      lead_id
      lead_name
      config_version
      uses_draft
      score_delta
      before { ${RESULT} }
      after { ${RESULT} }
      changes { item_key name points status_before status_after evidence source_url }
      skipped_checks
      diagnostics { code message retryable }
      findings { signal status summary source_urls }
    }
  }
`);

export const PREVIEW_MANY = parse(/* GraphQL */ `
  query McpPreviewLeadQualityBulk($entity_type: CrmEntityType!, $use_draft: Boolean, $limit: Int) {
    previewCrmLeadQualityBulk(entity_type: $entity_type, use_draft: $use_draft, limit: $limit) {
      config_version
      uses_draft
      leads_checked
      leads_with_instagram_reads
      higher
      lower
      unchanged
      newly_qualified
      no_longer_qualified
      average_before
      average_after
      top_changes { lead_id lead_name score_before score_after qualification_before qualification_after }
    }
  }
`);

export const previewLeadQualityRecalculationTool = defineTool({
  name: 'preview_lead_quality_recalculation',
  title: 'Preview lead quality recalculation',
  description: [
    '[CRM · Read-only] Shows what a recheck would change WITHOUT saving anything — no evidence, score or history is written.',
    'With lead_id: one lead, item by item (status before and after, points, the evidence and source). run_external_checks also runs the Instagram, Google Maps and website checks; deep reads Instagram afresh with more posts.',
    'Without lead_id: many leads of the type from their stored evidence and stored Instagram reads only (no new API calls) — how many would go up, down, newly qualify or stop qualifying.',
    'use_draft scores with the draft scoring model, so the effect of a settings change (for example a newly enabled Instagram check) can be seen before it is published.',
    API_NOT_QUALITY,
    DATA_RULE,
  ].join(' '),
  category: 'crm',
  listedOn: [GATEWAY_ENDPOINT, 'crm'],
  outward: true,
  schema: z
    .object({
      entity_type: leadTypeSchema,
      lead_id: z.string().min(1).max(64).optional().describe('One lead; leave out to preview many leads of the type.'),
      run_external_checks: z.boolean().default(false),
      deep: z.boolean().default(false),
      use_draft: z.boolean().default(false),
      limit: z.number().int().min(1).max(300).optional().describe('Many-lead preview only: how many of the newest leads (default 100).'),
    })
    .strict(),
  async run(context, args) {
    if (args.lead_id) {
      if (args.limit !== undefined) throw new GraphQLError('limit is for a many-lead preview; leave out lead_id or limit.', { extensions: { code: 'BAD_USER_INPUT' } });
      return runCrm(
        context,
        PREVIEW_ONE,
        { entity_type: args.entity_type, lead_id: args.lead_id, external: args.run_external_checks, deep: args.deep, use_draft: args.use_draft },
        'previewCrmLeadQuality'
      );
    }
    if (args.run_external_checks || args.deep) {
      throw new GraphQLError('A many-lead preview never calls out; pass lead_id to preview external or deep checks for one lead.', { extensions: { code: 'BAD_USER_INPUT' } });
    }
    return runCrm(context, PREVIEW_MANY, { entity_type: args.entity_type, use_draft: args.use_draft, limit: args.limit }, 'previewCrmLeadQualityBulk');
  },
});
