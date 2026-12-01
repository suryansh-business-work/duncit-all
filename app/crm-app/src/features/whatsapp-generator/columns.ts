import { waGroupLabel, waPhoneLabel } from '@duncit/utils';

import { accountNames } from '@/features/wa/accounts';
import type { WaAccount } from '@/features/wa/types';
import type { WaColumn } from '@/features/wa/useWaTable';
import { waDay, waYesNo } from '@/features/wa/when';
import type { Translate } from '@/i18n/fallback';
import type { CommunityRowData, ContactRowData, GroupRowData } from './types';

/**
 * The columns of the portal's Users, Groups and Communities tables: what each list can be sorted
 * and filtered by (the field names are the server's own) and what its download holds.
 */
type Facet = { value: string; label: string };

/** Which linked accounts a row comes from. */
const accountColumn = <Row extends { accounts: string[] }>(
  t: Translate,
  accounts: readonly WaAccount[],
): WaColumn<Row> => ({
  field: 'accounts',
  label: t('crmWaGen.accounts.column'),
  type: 'text',
  value: (row) => accountNames(row.accounts, accounts) || t('crmApp.common.dash'),
});

const peopleColumns = (t: Translate, countries: readonly Facet[]): WaColumn<ContactRowData>[] => {
  const dash = t('crmApp.common.dash');
  return [
    {
      field: 'display_name',
      label: t('crmWaGen.users.colName'),
      type: 'text',
      value: (row) => row.display_name,
    },
    {
      field: 'phone',
      label: t('crmWaGen.users.colPhone'),
      type: 'text',
      value: (row) => waPhoneLabel(row.phone, t('crmWa.common.hiddenNumber')),
    },
    {
      field: 'country',
      label: t('crmWaGen.users.colCountry'),
      type: 'enum',
      options: countries.map(({ value, label }) => ({ value, label: label || value })),
      value: (row) => row.country || dash,
    },
    {
      field: 'groups',
      label: t('crmWaGen.users.colGroups'),
      type: 'text',
      value: (row) => row.groups.map((group) => waGroupLabel(group, t)).join(', '),
    },
    {
      field: 'communities',
      label: t('crmWaGen.users.colCommunities'),
      type: 'text',
      value: (row) => row.communities.map((item) => item.name || item.jid).join(', '),
    },
  ];
};

const knownColumns = (t: Translate): WaColumn<ContactRowData>[] => [
  {
    field: 'is_lead',
    label: t('crmWaGen.users.colLead'),
    type: 'boolean',
    value: (row) => row.is_lead,
  },
  {
    field: 'is_duncit_user',
    label: t('crmWaGen.users.colDuncit'),
    type: 'boolean',
    value: (row) => row.is_duncit_user,
  },
  {
    field: 'groups_count',
    label: t('crmWaGen.users.colGroupsCount'),
    type: 'number',
    value: (row) => row.groups_count,
  },
  {
    field: 'admin_of',
    label: t('crmWaGen.users.colAdminOf'),
    type: 'number',
    value: (row) => row.admin_of,
  },
  {
    field: 'messages_count',
    label: t('crmWaGen.users.colMessages'),
    type: 'number',
    value: (row) => row.messages_count,
  },
  {
    field: 'last_message_at',
    label: t('crmWaGen.users.colLastMessage'),
    type: 'date',
    value: (row) => row.last_message_at,
  },
  {
    field: 'last_message_text',
    label: t('crmWaGen.users.colLastText'),
    type: 'text',
    sortable: false,
    value: (row) => row.last_message_text || t('crmApp.common.dash'),
  },
];

const flagColumns = (t: Translate): WaColumn<ContactRowData>[] => [
  {
    field: 'is_business',
    label: t('crmWaGen.users.colBusiness'),
    type: 'boolean',
    value: (row) => row.is_business,
  },
  {
    field: 'is_my_contact',
    label: t('crmWaGen.users.colSaved'),
    type: 'boolean',
    sortable: false,
    value: (row) => row.is_my_contact,
  },
  {
    field: 'is_blocked',
    label: t('crmWaGen.users.colBlocked'),
    type: 'boolean',
    sortable: false,
    value: (row) => row.is_blocked,
  },
  {
    field: 'number_hidden',
    label: t('crmWaGen.users.colHidden'),
    type: 'boolean',
    sortable: false,
    value: (row) => row.number_hidden,
  },
];

export const contactColumns = (
  t: Translate,
  countries: readonly Facet[],
  accounts: readonly WaAccount[],
): WaColumn<ContactRowData>[] => [
  ...peopleColumns(t, countries),
  accountColumn<ContactRowData>(t, accounts),
  ...knownColumns(t),
  ...flagColumns(t),
  {
    field: 'extracted_at',
    label: t('crmWaGen.users.colExtracted'),
    type: 'date',
    value: (row) => waDay(t, row.extracted_at),
  },
];

type AiField = 'ai_city' | 'ai_area' | 'ai_topic' | 'ai_user_type';

/** What AI read in a group's name. */
function aiColumns(t: Translate): WaColumn<GroupRowData>[] {
  const read = (field: AiField, label: string, sortable: boolean): WaColumn<GroupRowData> => ({
    field,
    label,
    type: 'text',
    sortable,
    value: (row) => row[field] || t('crmApp.common.dash'),
  });
  return [
    read('ai_city', t('crmWaGen.groups.colCity'), true),
    read('ai_area', t('crmWaGen.groups.colArea'), false),
    read('ai_topic', t('crmWaGen.groups.colTopic'), true),
    read('ai_user_type', t('crmWaGen.groups.colType'), false),
    {
      field: 'ai_tags',
      label: t('crmWaGen.groups.colTags'),
      type: 'text',
      sortable: false,
      value: (row) => row.ai_tags.join(', ') || t('crmApp.common.dash'),
    },
  ];
}

export const groupColumns = (
  t: Translate,
  accounts: readonly WaAccount[],
): WaColumn<GroupRowData>[] => [
  {
    field: 'name',
    label: t('crmWaGen.groups.colName'),
    type: 'text',
    value: (row) => row.name || t('crmApp.common.dash'),
  },
  {
    field: 'community_name',
    label: t('crmWaGen.groups.colCommunity'),
    type: 'text',
    value: (row) => row.community_name || t('crmApp.common.dash'),
  },
  accountColumn<GroupRowData>(t, accounts),
  {
    field: 'members_count',
    label: t('crmWaGen.groups.colMembers'),
    type: 'number',
    value: (row) => row.members_count,
  },
  {
    field: 'visible_members',
    label: t('crmWaGen.groups.colVisible'),
    type: 'number',
    value: (row) => row.visible_members,
  },
  ...aiColumns(t),
  {
    field: 'is_announce',
    label: t('crmWaGen.groups.colAnnounce'),
    type: 'boolean',
    sortable: false,
    value: (row) => waYesNo(t, row.is_announce),
  },
  {
    field: 'is_admin',
    label: t('crmWaGen.groups.colAdmin'),
    type: 'boolean',
    sortable: false,
    value: (row) => waYesNo(t, row.is_admin),
  },
  {
    field: 'group_created_at',
    label: t('crmWaGen.groups.colCreated'),
    type: 'date',
    value: (row) => waDay(t, row.group_created_at),
  },
  {
    field: 'synced_at',
    label: t('crmWaGen.groups.colSynced'),
    type: 'date',
    filterable: false,
    value: (row) => waDay(t, row.synced_at),
  },
];

export const communityColumns = (
  t: Translate,
  accounts: readonly WaAccount[],
): WaColumn<CommunityRowData>[] => [
  {
    field: 'name',
    label: t('crmWaGen.communities.colName'),
    type: 'text',
    value: (row) => row.name || t('crmApp.common.dash'),
  },
  {
    field: 'groups_count',
    label: t('crmWaGen.communities.colGroups'),
    type: 'number',
    value: (row) => row.groups_count,
  },
  {
    field: 'members_count',
    label: t('crmWaGen.communities.colMembers'),
    type: 'number',
    value: (row) => row.members_count,
  },
  accountColumn<CommunityRowData>(t, accounts),
];
