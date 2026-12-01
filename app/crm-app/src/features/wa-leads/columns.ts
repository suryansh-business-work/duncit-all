import {
  WA_NUMBER_STATUS_OPTIONS,
  WA_STAGE_OPTIONS,
  waBroadcastStatusView,
  waGroupLabel,
  waKindKey,
  waNumberStatusView,
  waRecipientStatusView,
  waStageView,
} from '@duncit/utils';

import { reasonText } from '@/features/wa/reasonText';
import type { WaColumn } from '@/features/wa/useWaTable';
import { waDay, waYesNo } from '@/features/wa/when';
import type { Translate } from '@/i18n/fallback';
import { leadTags } from './leadRules';
import type { BroadcastRowData, LeadRowData, RecipientRowData } from './types';

/**
 * The columns of the portal's WhatsApp Leads, Bulk sends and People tables: what each list can be
 * sorted and filtered by (the field names are the server's own) and what its download holds.
 */
type Countries = readonly { value: string; label: string }[];

const codeOptions = (t: Translate, options: readonly { value: string; labelKey: string }[]) =>
  options.map(({ value, labelKey }) => ({ value, label: t(labelKey) }));

const personColumns = (t: Translate, countries: Countries): WaColumn<LeadRowData>[] => {
  const dash = t('crmApp.common.dash');
  return [
    {
      field: 'name',
      label: t('crmWa.field.name'),
      type: 'text',
      value: (lead) => lead.name || lead.push_name || dash,
    },
    {
      field: 'phone',
      label: t('crmWa.field.phone'),
      type: 'text',
      value: (lead) => `+${lead.phone}`,
    },
    {
      field: 'stage',
      label: t('crmWa.field.stage'),
      type: 'enum',
      options: codeOptions(t, WA_STAGE_OPTIONS),
      value: (lead) => t(waStageView(lead.stage).labelKey),
    },
    {
      field: 'city',
      label: t('crmWa.field.city'),
      type: 'text',
      value: (lead) => lead.city || dash,
    },
    {
      field: 'area',
      label: t('crmWa.field.area'),
      type: 'text',
      value: (lead) => lead.area || dash,
    },
    {
      field: 'country',
      label: t('crmWa.field.country'),
      type: 'enum',
      options: countries.map(({ value, label }) => ({ value, label })),
      value: (lead) => lead.country || dash,
    },
    {
      field: 'user_type',
      label: t('crmWa.field.userType'),
      type: 'text',
      value: (lead) => lead.user_type || dash,
    },
  ];
};

/** Why a lead is left out of bulk sends, or no. */
function campaignText(t: Translate, lead: LeadRowData): string {
  if (lead.opted_out_at) return t('crmWaLeads.table.optedOut');
  return waYesNo(t, lead.do_not_campaign);
}

const groupingColumns = (t: Translate): WaColumn<LeadRowData>[] => [
  {
    field: 'tags',
    label: t('crmWa.field.tags'),
    type: 'text',
    // The server matches a tag anywhere in the list; there is no single value to order by.
    sortable: false,
    value: (lead) =>
      leadTags(lead)
        .map((tag) => tag.label)
        .join(', '),
  },
  {
    field: 'source_groups',
    label: t('crmWa.field.groupName'),
    type: 'text',
    value: (lead) => lead.source_groups.map((ref) => waGroupLabel(ref, t)).join(', '),
  },
  {
    field: 'source_communities',
    label: t('crmWa.field.community'),
    type: 'text',
    value: (lead) => lead.source_communities.map((ref) => waGroupLabel(ref, t)).join(', '),
  },
  {
    field: 'is_duncit_user',
    label: t('crmWa.field.duncitUser'),
    type: 'boolean',
    value: (lead) => waYesNo(t, lead.is_duncit_user),
  },
  {
    field: 'do_not_campaign',
    label: t('crmWaLeads.table.leftOut'),
    type: 'boolean',
    value: (lead) => campaignText(t, lead),
  },
  {
    field: 'number_status',
    label: t('crmWa.field.numberStatus'),
    type: 'enum',
    options: codeOptions(t, WA_NUMBER_STATUS_OPTIONS),
    sortable: false,
    value: (lead) => t(waNumberStatusView(lead.number_status).labelKey),
  },
];

const messageColumns = (t: Translate): WaColumn<LeadRowData>[] => [
  {
    field: 'messages_sent',
    label: t('crmWa.field.messagesSent'),
    type: 'number',
    value: (lead) => lead.messages_sent,
  },
  {
    field: 'messages_received',
    label: t('crmWa.field.messagesReceived'),
    type: 'number',
    value: (lead) => lead.messages_received,
  },
  {
    field: 'group_messages',
    label: t('crmWa.field.groupMessages'),
    type: 'number',
    value: (lead) => lead.group_messages,
  },
  {
    field: 'last_message_text',
    label: t('crmWa.field.lastMessage'),
    type: 'text',
    sortable: false,
    filterable: false,
    value: (lead) => lead.last_message_text || t('crmApp.common.dash'),
  },
  {
    field: 'last_message_at',
    label: t('crmWa.field.lastMessageAt'),
    type: 'date',
    value: (lead) => waDay(t, lead.last_message_at),
  },
  {
    field: 'last_received_at',
    label: t('crmWa.field.lastReceivedAt'),
    type: 'date',
    value: (lead) => waDay(t, lead.last_received_at),
  },
  {
    field: 'imported_at',
    label: t('crmWa.field.importedAt'),
    type: 'date',
    value: (lead) => waDay(t, lead.imported_at),
  },
];

/** `countries` are the ones the leads hold, for the country filter. */
export const leadColumns = (t: Translate, countries: Countries): WaColumn<LeadRowData>[] => [
  ...personColumns(t, countries),
  ...groupingColumns(t),
  ...messageColumns(t),
];

const BROADCAST_STATUSES = ['DRAFT', 'RUNNING', 'PAUSED', 'DONE', 'CANCELLED'] as const;
const KINDS = ['TEXT', 'IMAGE', 'VIDEO', 'AUDIO', 'DOCUMENT'] as const;
const RECIPIENT_STATUSES = ['PENDING', 'SENDING', 'SENT', 'FAILED', 'SKIPPED'] as const;

/** Numbers and moments the server works out per row: shown, never ordered or filtered by. */
function workedOut(t: Translate): WaColumn<BroadcastRowData>[] {
  const counted = (
    field: 'failed' | 'skipped' | 'replied' | 'days_left',
    label: string,
  ): WaColumn<BroadcastRowData> => ({
    field,
    label,
    type: 'number',
    sortable: false,
    filterable: false,
    value: (row) => row[field],
  });
  return [
    counted('failed', t('crmWaLeads.broadcast.failed')),
    counted('skipped', t('crmWaLeads.broadcast.skipped')),
    counted('replied', t('crmWaLeads.broadcast.replied')),
    counted('days_left', t('crmWaLeads.broadcast.daysLeft')),
    {
      field: 'next_send_at',
      label: t('crmWaLeads.broadcast.nextSend'),
      type: 'date',
      sortable: false,
      filterable: false,
      value: (row) => waDay(t, row.next_send_at),
    },
    {
      field: 'created_by_name',
      label: t('crmWaLeads.broadcast.createdBy'),
      type: 'text',
      sortable: false,
      filterable: false,
      value: (row) => row.created_by_name || t('crmApp.common.dash'),
    },
  ];
}

export const broadcastColumns = (t: Translate): WaColumn<BroadcastRowData>[] => [
  { field: 'name', label: t('shell.common.name'), type: 'text', value: (row) => row.name },
  {
    field: 'status',
    label: t('shell.common.status'),
    type: 'enum',
    options: BROADCAST_STATUSES.map((value) => ({
      value,
      label: t(waBroadcastStatusView(value).labelKey),
    })),
    value: (row) => t(waBroadcastStatusView(row.status).labelKey),
  },
  {
    field: 'kind',
    label: t('shell.common.type'),
    type: 'enum',
    options: KINDS.map((value) => ({ value, label: t(waKindKey(value)) })),
    sortable: false,
    value: (row) => t(waKindKey(row.kind)),
  },
  {
    field: 'sent',
    label: t('crmWaLeads.broadcast.progress'),
    type: 'number',
    value: (row) => row.sent,
  },
  ...workedOut(t),
  {
    field: 'created_at',
    label: t('shell.common.created'),
    type: 'date',
    value: (row) => waDay(t, row.created_at),
  },
];

export const recipientColumns = (t: Translate): WaColumn<RecipientRowData>[] => [
  {
    field: 'name',
    label: t('shell.common.name'),
    type: 'text',
    value: (row) => row.name || t('crmApp.common.dash'),
  },
  {
    field: 'phone',
    label: t('shell.common.phone'),
    type: 'text',
    value: (row) => `+${row.phone}`,
  },
  {
    field: 'status',
    label: t('shell.common.status'),
    type: 'enum',
    options: RECIPIENT_STATUSES.map((value) => ({
      value,
      label: t(waRecipientStatusView(value).labelKey),
    })),
    value: (row) => t(waRecipientStatusView(row.status).labelKey),
  },
  {
    field: 'reason',
    label: t('crmWaLeads.broadcast.reason'),
    type: 'text',
    sortable: false,
    // The server keeps codes; a typed sentence would never match one.
    filterable: false,
    value: (row) => (row.reason ? reasonText(t, row.reason) : t('crmApp.common.dash')),
  },
  {
    field: 'sent_at',
    label: t('crmWaLeads.broadcast.sentAt'),
    type: 'date',
    value: (row) => waDay(t, row.sent_at),
  },
  {
    field: 'replied_at',
    label: t('crmWaLeads.broadcast.repliedAt'),
    type: 'date',
    value: (row) => waDay(t, row.replied_at),
  },
];
