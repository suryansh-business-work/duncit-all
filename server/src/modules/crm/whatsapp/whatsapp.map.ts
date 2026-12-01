/**
 * Stored WhatsApp rows as the GraphQL types read them. Rows written before a field existed have no
 * value for it, so every non-null field gets one here.
 */
import type { WaCommunityDoc, WaContactDoc, WaExtractionJobDoc, WaGroupDoc, WaUserLeadDoc } from './whatsapp.model';
import { plainProblemOrNull } from './whatsapp.problems';

const iso = (value: Date | string | null | undefined): string | null => (value ? new Date(value).toISOString() : null);

/** A lean document: any field may be missing on a row stored before it existed. */
type Stored<T> = { [K in keyof T]?: T[K] | null };
type Ref = { jid?: string | null; name?: string | null };

type GroupRef = Ref & { community_name?: string | null };

/** The numbers of the accounts a row names. */
const phones = (accounts: readonly { phone?: string | null }[] | null | undefined): string[] =>
  (accounts ?? []).map((account) => account.phone ?? '').filter(Boolean);

const ref = (r: Ref) => ({ jid: r.jid ?? '', name: r.name ?? '' });

/** A group with its community; null when it stands alone, or was stored before communities were kept beside it. */
const groupRef = (r: GroupRef) => ({ ...ref(r), community_name: r.community_name || null });

export const toCommunity = (d: Stored<WaCommunityDoc>) => ({
  id: String(d._id),
  community_jid: d.community_jid,
  name: d.name ?? '',
  groups_count: d.groups_count ?? 0,
  members_count: d.members_count ?? 0,
  accounts: phones(d.accounts),
});

export const toGroup = (d: Stored<WaGroupDoc>) => ({
  id: String(d._id),
  group_jid: d.group_jid,
  name: d.name ?? '',
  community_jid: d.community_jid ?? null,
  community_name: d.community_name || null,
  members_count: d.members_count ?? 0,
  visible_members: d.visible_members ?? 0,
  description: d.description || null,
  is_announce: !!d.is_announce,
  is_admin: !!d.is_admin,
  accounts: phones(d.accounts),
  group_created_at: iso(d.group_created_at),
  synced_at: iso(d.synced_at),
  ai_city: d.ai_city || null,
  ai_area: d.ai_area || null,
  ai_topic: d.ai_topic || null,
  ai_tags: d.ai_tags ?? [],
  ai_user_type: d.ai_user_type || null,
});

export const toContact = (d: Stored<WaContactDoc>) => ({
  id: String(d._id),
  contact_jid: d.contact_jid,
  phone: d.phone ?? '',
  name: d.name ?? '',
  push_name: d.push_name ?? '',
  is_business: !!d.is_business,
  short_name: d.short_name || null,
  verified_name: d.verified_name || null,
  display_name: d.display_name || d.name || d.push_name || '',
  is_my_contact: !!d.is_my_contact,
  is_blocked: !!d.is_blocked,
  number_hidden: !!d.number_hidden || !d.phone,
  country: d.country || null,
  groups: (d.groups ?? []).map((g) => ({ ...groupRef(g), is_admin: !!g.is_admin })),
  communities: (d.communities ?? []).map(ref),
  groups_count: d.groups_count ?? 0,
  admin_of: d.admin_of ?? 0,
  messages_count: d.messages_count ?? 0,
  last_message_at: iso(d.last_message_at),
  last_message_text: d.last_message_text || null,
  source_account: d.source_account || null,
  accounts: phones(d.accounts),
  is_lead: !!d.is_lead,
  is_duncit_user: !!d.is_duncit_user,
  extracted_at: iso(d.extracted_at),
});

export const toUserLead = (d: Stored<WaUserLeadDoc>) => ({
  id: String(d._id),
  phone: d.phone,
  name: d.name ?? '',
  contact_jid: d.contact_jid ?? '',
  source_account: d.source_account ?? '',
  source_communities: (d.source_communities ?? []).map(ref),
  source_groups: (d.source_groups ?? []).map(groupRef),
  imported_at: iso(d.imported_at),
  push_name: d.push_name || null,
  is_business: !!d.is_business,
  is_my_contact: !!d.is_my_contact,
  is_group_admin: !!d.is_group_admin,
  country: d.country || null,
  city: d.city || null,
  area: d.area || null,
  state: d.state || null,
  user_type: d.user_type || null,
  language: d.language || null,
  tags: d.tags ?? [],
  ai_tags: d.ai_tags ?? [],
  ai_summary: d.ai_summary || null,
  ai_confidence: d.ai_confidence ?? 0,
  ai_tagged_at: iso(d.ai_tagged_at),
  stage: d.stage ?? 'NEW',
  notes: d.notes || null,
  list_ids: (d.list_ids ?? []).map(String),
  do_not_campaign: !!d.do_not_campaign,
  do_not_campaign_reason: d.do_not_campaign_reason || null,
  do_not_campaign_at: iso(d.do_not_campaign_at),
  do_not_campaign_by: d.do_not_campaign_by || null,
  opted_out_at: iso(d.opted_out_at),
  number_status: d.number_status ?? 'UNKNOWN',
  number_checked_at: iso(d.number_checked_at),
  is_duncit_user: !!d.is_duncit_user,
  messages_sent: d.messages_sent ?? 0,
  messages_received: d.messages_received ?? 0,
  group_messages: d.group_messages ?? 0,
  last_sent_at: iso(d.last_sent_at),
  last_received_at: iso(d.last_received_at),
  last_message_at: iso(d.last_message_at),
  last_message_text: d.last_message_text || null,
  has_replied: !!d.has_replied,
});

const JOB_COUNTS = ['members', 'hidden', 'named', 'already_leads', 'duncit_users'] as const;

export const toExtraction = (j: Stored<WaExtractionJobDoc> | null | undefined) =>
  j
    ? {
        ...j,
        ...Object.fromEntries(JOB_COUNTS.map((key) => [key, j[key] ?? 0])),
        id: String(j._id),
        error: plainProblemOrNull(j.error),
        account_id: j.account_key ?? null,
        account_phone: j.account_phone || null,
        accounts_total: j.accounts_total ?? 1,
        accounts_done: j.accounts_done ?? 0,
        started_at: iso(j.started_at),
        finished_at: iso(j.finished_at),
      }
    : null;
