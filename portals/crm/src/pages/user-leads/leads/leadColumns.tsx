import { actionsColumn, dateColumn, EM_DASH, type DuncitColumn, type DuncitColumnOption } from '@duncit/table';
import type { Translate } from '@duncit/shell';
import { WA_NUMBER_STATUS_OPTIONS, WA_STAGE_OPTIONS, waNumberStatusView, waStageView } from '@duncit/utils';
import CodeChip from '../../../components/wa-shared/CodeChip';
import type { LeadFacets, LeadRow } from '../waLeads.gql';
import {
  campaignText,
  leadTagItems,
  renderCampaign,
  renderCommunities,
  renderDuncit,
  renderGroups,
  renderName,
  renderPhone,
  renderTags,
  sourceName,
} from './leadCells';

export interface LeadColumnOptions {
  facets: LeadFacets | null;
  onEdit: (lead: LeadRow) => void;
  onDelete: (lead: LeadRow) => void;
}

const codeOptions = (t: Translate, options: readonly { value: string; labelKey: string }[]): DuncitColumnOption[] =>
  options.map((option) => ({ value: option.value, label: t(option.labelKey) }));

const renderStage = (lead: LeadRow) => <CodeChip view={waStageView(lead.stage)} />;
const renderNumber = (lead: LeadRow) => <CodeChip view={waNumberStatusView(lead.number_status)} variant="outlined" />;

/** Who the lead is and where they are from. */
const personColumns = (t: Translate, facets: LeadFacets | null): DuncitColumn<LeadRow>[] => [
  { field: 'name', headerName: t('crmWa.field.name'), type: 'text', minWidth: 200, cellRenderer: renderName, valueGetter: (lead) => lead.name || lead.push_name || EM_DASH },
  { field: 'phone', headerName: t('crmWa.field.phone'), type: 'text', minWidth: 170, cellRenderer: renderPhone, valueGetter: (lead) => `+${lead.phone}` },
  {
    field: 'stage',
    headerName: t('crmWa.field.stage'),
    type: 'enum',
    options: codeOptions(t, WA_STAGE_OPTIONS),
    width: 140,
    cellRenderer: renderStage,
    valueGetter: (lead) => t(waStageView(lead.stage).labelKey),
  },
  { field: 'city', headerName: t('crmWa.field.city'), type: 'text', width: 130, valueGetter: (lead) => lead.city || EM_DASH },
  { field: 'area', headerName: t('crmWa.field.area'), type: 'text', width: 130, valueGetter: (lead) => lead.area || EM_DASH },
  {
    field: 'country',
    headerName: t('crmWa.field.country'),
    type: 'enum',
    options: (facets?.countries ?? []).map((item) => ({ value: item.value, label: item.label })),
    width: 110,
    valueGetter: (lead) => lead.country || EM_DASH,
  },
  { field: 'user_type', headerName: t('crmWa.field.userType'), type: 'text', width: 140, valueGetter: (lead) => lead.user_type || EM_DASH },
];

/** Tags, sources and the flags that decide who may be written to. */
const groupingColumns = (t: Translate): DuncitColumn<LeadRow>[] => [
  {
    field: 'tags',
    headerName: t('crmWa.field.tags'),
    type: 'text',
    // The server matches a tag anywhere in the list; there is no single value to order by.
    sortable: false,
    minWidth: 220,
    cellRenderer: renderTags,
    valueGetter: (lead) => leadTagItems(lead).map((item) => item.label).join(', '),
  },
  {
    field: 'source_groups',
    headerName: t('crmWa.field.groupName'),
    type: 'text',
    minWidth: 220,
    cellRenderer: renderGroups,
    valueGetter: (lead) => (lead.source_groups ?? []).map((ref) => sourceName(ref, t)).join(', '),
  },
  {
    field: 'source_communities',
    headerName: t('crmWa.field.community'),
    type: 'text',
    minWidth: 180,
    cellRenderer: renderCommunities,
    valueGetter: (lead) => (lead.source_communities ?? []).map((ref) => sourceName(ref, t)).join(', '),
  },
  {
    field: 'is_duncit_user',
    headerName: t('crmWa.field.duncitUser'),
    type: 'boolean',
    width: 130,
    cellRenderer: renderDuncit,
    valueGetter: (lead) => (lead.is_duncit_user ? t('crmWa.common.yes') : t('crmWa.common.no')),
  },
  {
    field: 'do_not_campaign',
    headerName: t('crmWaLeads.table.leftOut'),
    type: 'boolean',
    width: 190,
    cellRenderer: renderCampaign,
    valueGetter: (lead) => campaignText(lead, t),
  },
  {
    field: 'number_status',
    headerName: t('crmWa.field.numberStatus'),
    type: 'enum',
    options: codeOptions(t, WA_NUMBER_STATUS_OPTIONS),
    sortable: false,
    width: 150,
    cellRenderer: renderNumber,
    valueGetter: (lead) => t(waNumberStatusView(lead.number_status).labelKey),
  },
];

/** What was written, by whom and when. */
const messageColumns = (t: Translate): DuncitColumn<LeadRow>[] => [
  { field: 'messages_sent', headerName: t('crmWa.field.messagesSent'), type: 'number', width: 120 },
  { field: 'messages_received', headerName: t('crmWa.field.messagesReceived'), type: 'number', width: 140 },
  { field: 'group_messages', headerName: t('crmWa.field.groupMessages'), type: 'number', width: 140 },
  {
    field: 'last_message_text',
    headerName: t('crmWa.field.lastMessage'),
    type: 'text',
    sortable: false,
    filterable: false,
    minWidth: 220,
    valueGetter: (lead) => lead.last_message_text || EM_DASH,
  },
  dateColumn<LeadRow>({ field: 'last_message_at', headerName: t('crmWa.field.lastMessageAt'), hide: false }),
  dateColumn<LeadRow>({ field: 'last_received_at', headerName: t('crmWa.field.lastReceivedAt'), hide: false }),
  dateColumn<LeadRow>({ field: 'imported_at', headerName: t('crmWa.field.importedAt'), hide: false }),
];

/** Every column of the leads table; each one filters and sorts by what the server can answer. */
export function buildLeadColumns(t: Translate, { facets, onEdit, onDelete }: LeadColumnOptions): DuncitColumn<LeadRow>[] {
  return [
    ...personColumns(t, facets),
    ...groupingColumns(t),
    ...messageColumns(t),
    actionsColumn<LeadRow>({
      onEdit,
      onDelete,
      edit: { ariaLabel: t('crmWaLeads.table.editLead') },
      delete: { ariaLabel: t('crmWaLeads.table.deleteLead') },
    }),
  ];
}
