import type { SearchProvider, SearchRow } from '../globalSearch.types';
import { clip, line, pick, seg, str, words } from './helpers';

/**
 * Global search providers for the CRM, Marketing and Communications consoles.
 * Every `table` is a read those consoles already run, so the resolver's own
 * role and scope checks decide what each person finds. Paths are the routes in
 * portals/{crm,marketing,communications}/src/App.tsx.
 */

/** The first contact of a lead that has a phone or an email: "9876543210" or "a@b.com". */
const contactLine = (row: SearchRow): string | null => {
  const contacts = Array.isArray(row.contacts) ? (row.contacts as SearchRow[]) : [];
  for (const contact of contacts) {
    const found = pick(contact ?? {}, 'mobile_number', 'whatsapp_number', 'email');
    if (found) return found;
  }
  return null;
};

const LEAD_SELECT = 'city lead_status contacts { name mobile_number whatsapp_number email }';

const leadSubtitle = (row: SearchRow, ...before: unknown[]): string | null => line(...before, row.city, contactLine(row), words(row.lead_status));

/** Where each campaign channel lists its campaigns (portals/marketing/src/pages/campaigns/channels.ts). */
const CAMPAIGN_CHANNEL_PATH: Readonly<Record<string, string>> = {
  EMAIL: '/campaigns/email',
  WHATSAPP: '/campaigns/whatsapp',
  NOTIFICATION: '/campaigns/app/notifications',
  POPUP: '/campaigns/app/popups',
  STATUS: '/campaigns/app/status',
  INSTAGRAM: '/campaigns/social/instagram',
  FACEBOOK: '/campaigns/social/facebook',
  THREADS: '/campaigns/social/threads',
  YOUTUBE: '/campaigns/social/youtube',
  LINKEDIN: '/campaigns/social/linkedin',
  X: '/campaigns/social/x',
};

const campaignPath = (row: SearchRow): string | null => {
  const base = CAMPAIGN_CHANNEL_PATH[str(row.channel)];
  return base ? `${base}/${seg(row.id)}` : '/campaigns';
};

export const CRM_SEARCH_PROVIDERS: readonly SearchProvider[] = [
  // ───────────────────────────── CRM portal ─────────────────────────────
  {
    key: 'crm.venueLead',
    portal: 'crm',
    entityKey: 'venueLead',
    entityLabel: 'Venue lead',
    table: 'venueLeadsTable',
    select: `id venue_name ${LEAD_SELECT}`,
    title: (row) => pick(row, 'venue_name'),
    subtitle: (row) => leadSubtitle(row),
    path: (row) => `/venue-leads/${seg(row.id)}/view`,
    keywords: ['venue lead', 'venue', 'cafe', 'space', 'lead', 'venue owner'],
  },
  {
    key: 'crm.hostLead',
    portal: 'crm',
    entityKey: 'hostLead',
    entityLabel: 'Host lead',
    table: 'hostLeadsTable',
    select: `id host_name organization_name ${LEAD_SELECT}`,
    title: (row) => pick(row, 'host_name'),
    subtitle: (row) => leadSubtitle(row, row.organization_name),
    path: (row) => `/host-leads/${seg(row.id)}/view`,
    keywords: ['host lead', 'host', 'organiser', 'organizer', 'lead', 'event host'],
  },
  {
    key: 'crm.ecommLead',
    portal: 'crm',
    entityKey: 'ecommLead',
    entityLabel: 'Ecomm lead',
    table: 'ecommLeadsTable',
    select: `id seller_name brand_name ${LEAD_SELECT}`,
    title: (row) => pick(row, 'seller_name', 'brand_name'),
    subtitle: (row) => leadSubtitle(row, row.brand_name),
    path: (row) => `/ecomm-leads/${seg(row.id)}/view`,
    keywords: ['ecomm lead', 'ecommerce lead', 'seller', 'brand', 'seller lead', 'lead'],
  },
  {
    key: 'crm.creatorLead',
    portal: 'crm',
    entityKey: 'creatorLead',
    entityLabel: 'Creator lead',
    table: 'creatorLeadsTable',
    select: `id creator_name handle primary_platform ${LEAD_SELECT}`,
    title: (row) => pick(row, 'creator_name', 'handle'),
    subtitle: (row) => leadSubtitle(row, row.handle, row.primary_platform),
    path: (row) => `/creator-leads/${seg(row.id)}/view`,
    keywords: ['creator lead', 'creator', 'influencer', 'instagram creator', 'lead'],
  },
  {
    key: 'crm.communityLead',
    portal: 'crm',
    entityKey: 'communityLead',
    entityLabel: 'Community lead',
    table: 'communityLeadsTable',
    select: `id community_name platform ${LEAD_SELECT}`,
    title: (row) => pick(row, 'community_name'),
    subtitle: (row) => leadSubtitle(row, row.platform),
    path: (row) => `/community-leads/${seg(row.id)}/view`,
    keywords: ['community lead', 'community', 'group', 'club lead', 'lead'],
  },
  {
    key: 'crm.leadCandidate',
    portal: 'crm',
    entityKey: 'leadCandidate',
    entityLabel: 'Researched lead',
    table: 'crmLeadCandidatesTable',
    select: 'id name city category status lead_type',
    title: (row) => pick(row, 'name'),
    subtitle: (row) => line(words(row.lead_type), row.category, row.city, words(row.status)),
    path: () => '/lead-research',
    keywords: ['lead research', 'researched lead', 'candidate', 'discovery', 'review queue'],
  },
  {
    key: 'crm.callPrompt',
    portal: 'crm',
    entityKey: 'callPrompt',
    entityLabel: 'Call prompt',
    table: 'crmCallPromptsTable',
    select: 'id name description language is_active',
    title: (row) => pick(row, 'name'),
    subtitle: (row) => line(clip(str(row.description), 70), row.language, row.is_active === false ? 'inactive' : ''),
    path: () => '/call-prompts',
    keywords: ['call prompt', 'prompt', 'ai call', 'call script', 'calling'],
  },
  {
    key: 'crm.leadEmailTemplate',
    portal: 'crm',
    entityKey: 'leadEmailTemplate',
    entityLabel: 'CRM email template',
    table: 'crmEmailTemplatesTable',
    // This row has no `id`; the alias gives the search the one field every provider's rows carry.
    select: 'id: template_id name slug subject is_active',
    title: (row) => pick(row, 'name', 'slug'),
    subtitle: (row) => line(clip(str(row.subject), 70), row.is_active === false ? 'inactive' : ''),
    path: (row) => `/email-templates/${seg(row.id)}`,
    keywords: ['email template', 'crm template', 'mail template', 'template', 'lead email'],
  },

  // ─────────────────────────── Marketing portal ──────────────────────────
  {
    key: 'marketing.campaign',
    portal: 'marketing',
    entityKey: 'campaign',
    entityLabel: 'Campaign',
    table: 'campaignsTable',
    select: 'id channel name state',
    title: (row) => pick(row, 'name'),
    subtitle: (row) => line(words(row.channel), words(row.state)),
    path: campaignPath,
    keywords: ['campaign', 'email campaign', 'whatsapp campaign', 'push', 'notification', 'popup', 'social campaign', 'broadcast'],
  },
  {
    key: 'marketing.websiteCampaign',
    portal: 'marketing',
    entityKey: 'websiteCampaign',
    entityLabel: 'Website campaign',
    table: 'websiteCampaignsTable',
    select: 'id name status objective',
    title: (row) => pick(row, 'name'),
    subtitle: (row) => line(words(row.objective), words(row.status)),
    path: (row) => `/campaigns/website/${seg(row.id)}`,
    keywords: ['website campaign', 'site campaign', 'banner campaign', 'website', 'ab test'],
  },
  {
    key: 'marketing.websiteOccasion',
    portal: 'marketing',
    entityKey: 'websiteOccasion',
    entityLabel: 'Website occasion',
    table: 'websiteOccasionsTable',
    select: 'id name occasion_type status',
    title: (row) => pick(row, 'name'),
    subtitle: (row) => line(words(row.occasion_type), words(row.status)),
    path: (row) => `/occasions/website/${seg(row.id)}`,
    keywords: ['website occasion', 'occasion', 'festival', 'diwali', 'holi', 'seasonal'],
  },
  {
    key: 'marketing.audienceList',
    portal: 'marketing',
    entityKey: 'audienceList',
    entityLabel: 'Audience list',
    table: 'audienceListsTable',
    select: 'id name kind owner',
    title: (row) => pick(row, 'name'),
    subtitle: (row) => line(words(row.kind), row.owner),
    path: (row) => `/audience/${seg(row.id)}`,
    keywords: ['audience list', 'audience', 'list', 'segment', 'target audience', 'crm audience'],
  },
  {
    key: 'marketing.audienceMember',
    portal: 'marketing',
    entityKey: 'audienceMember',
    entityLabel: 'Audience member',
    table: 'audienceTable',
    select: 'id full_name email phone city',
    title: (row) => pick(row, 'full_name', 'email', 'phone'),
    subtitle: (row) => line(row.email, row.phone, row.city),
    path: () => '/audience',
    keywords: ['audience', 'app user', 'user', 'member', 'customer', 'subscriber', 'contact'],
  },
  {
    key: 'marketing.shortLink',
    portal: 'marketing',
    entityKey: 'shortLink',
    entityLabel: 'Short link',
    table: 'shortLinksTable',
    select: 'id code label is_external',
    title: (row) => pick(row, 'label', 'code'),
    subtitle: (row) => line(row.code, row.is_external === true ? 'external link' : 'short link'),
    path: (row) => (row.is_external === true ? `/external-links/${seg(row.id)}` : `/short-links/${seg(row.id)}`),
    keywords: ['short link', 'link', 'utm', 'tracking link', 'url', 'external link', 'qr'],
  },
  {
    key: 'marketing.competitor',
    portal: 'marketing',
    entityKey: 'competitor',
    entityLabel: 'Competitor',
    table: 'competitorsTable',
    select: 'id name city status',
    title: (row) => pick(row, 'name'),
    subtitle: (row) => line(row.city, words(row.status)),
    path: (row) => `/competitors/all/${seg(row.id)}`,
    keywords: ['competitor', 'competition', 'rival', 'competitor analysis', 'tracked competitor'],
  },
  {
    key: 'marketing.socialPost',
    portal: 'marketing',
    entityKey: 'socialPost',
    entityLabel: 'Social post',
    table: 'socialPostsTable',
    select: 'id text account_name platform',
    title: (row) => clip(pick(row, 'text')?.split('\n')[0] ?? ''),
    subtitle: (row) => line(row.account_name, words(row.platform)),
    path: () => '/settings/social-accounts',
    keywords: ['social post', 'post', 'instagram post', 'facebook post', 'reel', 'published post'],
  },
  {
    key: 'marketing.socialFollower',
    portal: 'marketing',
    entityKey: 'socialFollower',
    entityLabel: 'Social follower',
    table: 'socialFollowersTable',
    select: 'id username name platform account_name',
    title: (row) => pick(row, 'name', 'username'),
    subtitle: (row) => line(row.username ? `@${str(row.username)}` : '', words(row.platform), row.account_name),
    path: () => '/dms/followers',
    keywords: ['follower', 'social follower', 'instagram follower', 'followers', 'fan'],
  },
  {
    key: 'marketing.podPromo',
    portal: 'marketing',
    entityKey: 'podPromo',
    entityLabel: 'Pod promotion',
    table: 'podPromosTable',
    select: 'id pod_title club_name city_name status',
    title: (row) => pick(row, 'pod_title'),
    subtitle: (row) => line(row.club_name, row.city_name, words(row.status)),
    path: () => '/publish/pod-promos',
    keywords: ['pod promo', 'pod promotion', 'promo', 'pod post', 'instagram promo'],
  },
  {
    key: 'marketing.podBanner',
    portal: 'marketing',
    entityKey: 'podBanner',
    entityLabel: 'Pod banner',
    table: 'podBannersTable',
    select: 'id name pod_title club_name city_name',
    title: (row) => pick(row, 'name', 'pod_title'),
    subtitle: (row) => line(row.pod_title, row.club_name, row.city_name),
    path: (row) => `/studio/banners/${seg(row.id)}`,
    keywords: ['banner', 'pod banner', 'creative', 'poster', 'design'],
  },
  {
    key: 'marketing.outreachEnrollment',
    portal: 'marketing',
    entityKey: 'outreachEnrollment',
    entityLabel: 'Outreach enrollment',
    table: 'outreachEnrollmentsTable',
    select: 'id lead_name lead_company sequence_name status',
    title: (row) => pick(row, 'lead_name', 'lead_company'),
    subtitle: (row) => line(row.lead_company, row.sequence_name, words(row.status)),
    path: () => '/outreach/sequences',
    keywords: ['outreach', 'sequence', 'enrollment', 'follow up sequence', 'cold outreach'],
  },

  // ────────────────────────── Communications portal ──────────────────────
  {
    key: 'communications.emailLog',
    portal: 'communications',
    entityKey: 'emailLog',
    entityLabel: 'Email log',
    table: 'emailLogsTable',
    select: 'id to subject status template',
    title: (row) => pick(row, 'subject', 'template', 'to'),
    subtitle: (row) => line(row.to, words(row.status)),
    path: () => '/emails/logs',
    keywords: ['email log', 'email', 'mail log', 'sent email', 'delivery', 'bounce', 'mail'],
  },
  {
    key: 'communications.callLog',
    portal: 'communications',
    entityKey: 'callLog',
    entityLabel: 'Call log',
    table: 'crmCallLogsTable',
    select: 'id contact_name contact_value status direction',
    title: (row) => pick(row, 'contact_name', 'contact_value'),
    subtitle: (row) => line(row.contact_name ? row.contact_value : '', words(row.direction), words(row.status)),
    path: () => '/calls/logs',
    keywords: ['call log', 'call', 'phone call', 'calls', 'recording', 'dialer', 'call history'],
  },
];
