import { EM_DASH, dateColumn, type DuncitColumn } from '@duncit/table';
import { PlatformIcons } from '@duncit/ui';
import { CAMPAIGN_DEVICES, CAMPAIGN_PERSON_TYPES, CAMPAIGN_RECIPIENT_STATUSES, CAMPAIGN_SKIP_REASONS } from '@duncit/utils';
import { isAppChannel, type CampaignChannel } from '../../channels';
import { deviceLabel, personLabel, skipReasonLabel, statusLabel, type T } from '../../labels';
import type { CampaignRecipient } from '../../queries';
import type { CampaignNumbers } from '../../rates';
import { foundHow } from '../../../found-contacts/labels';
import { RecipientStatusChip } from '../../shared/history';

type Column = DuncitColumn<CampaignRecipient>;

interface Args {
  t: T;
  channel: CampaignChannel;
  numbers: CampaignNumbers;
  currency: string;
  formatDateTime: (value: Date | string) => string;
}

/** How the contact mapping found the address they were written to on; a dash when it is their own. An app campaign writes to accounts. */
const foundColumn = (t: T): Column => ({
  field: 'found_source',
  headerName: t('marketing.foundContacts.addressFound'),
  type: 'text',
  minWidth: 220,
  sortable: false,
  filterable: false,
  valueGetter: ({ found_via, found_source }) => (found_via && found_source ? foundHow(t, { via: found_via, source: found_source }) : EM_DASH),
});

/** Why somebody was left out, or what the mail server said. */
const reasonText = (t: T, { reason_code, reason }: CampaignRecipient): string => (reason_code ? skipReasonLabel(t, reason_code) : reason) || EM_DASH;

const who = (t: T): Column[] => [
  { field: 'name', headerName: t('marketing.campaigns.recipient.name'), type: 'text', flex: 1, minWidth: 160, valueGetter: (row) => row.name || EM_DASH },
  // Not searched or filtered: a seat that does not see a lead's address cannot look one up by it either.
  { field: 'address', headerName: t('marketing.campaigns.recipient.address'), type: 'text', minWidth: 190, sortable: false, filterable: false, valueGetter: (row) => row.address || EM_DASH },
  {
    field: 'person_type',
    headerName: t('marketing.campaigns.recipient.type'),
    type: 'enum',
    width: 160,
    options: CAMPAIGN_PERSON_TYPES.map((value) => ({ value, label: personLabel(t, value) })),
    valueGetter: (row) => personLabel(t, row.person_type),
  },
];

const outcome = (t: T): Column[] => [
  {
    field: 'status',
    headerName: t('shell.common.status'),
    type: 'enum',
    width: 130,
    options: CAMPAIGN_RECIPIENT_STATUSES.map((value) => ({ value, label: statusLabel(t, value) })),
    valueGetter: (row) => statusLabel(t, row.status),
    cellRenderer: (row) => <RecipientStatusChip status={row.status} />,
  },
  {
    field: 'reason_code',
    headerName: t('marketing.campaigns.recipient.reason'),
    type: 'enum',
    minWidth: 180,
    options: CAMPAIGN_SKIP_REASONS.map((value) => ({ value, label: skipReasonLabel(t, value) })),
    valueGetter: (row) => reasonText(t, row),
  },
];

const pushText = (t: T, { push_devices }: CampaignRecipient): string => (push_devices ?? []).map((device) => deviceLabel(t, device)).join(', ') || EM_DASH;

/** The devices that took a notification's push. The server filters by them, and has no order for several at once. */
const pushColumn = (t: T): Column => ({
  field: 'push_devices',
  headerName: t('marketing.campaigns.notification.pushDevices'),
  type: 'enum',
  width: 150,
  sortable: false,
  options: CAMPAIGN_DEVICES.map((value) => ({ value, label: deviceLabel(t, value) })),
  valueGetter: (row) => pushText(t, row),
  cellRenderer: (row) => (row.push_devices?.length ? <PlatformIcons platforms={row.push_devices} /> : EM_DASH),
});

/** The moments and counts only some channels report. The server keeps them, and neither sorts nor filters by them. */
function channelColumns({ t, channel, numbers, currency, formatDateTime }: Args): Column[] {
  const moment = (field: 'delivered_at' | 'replied_at' | 'dismissed_at' | 'unsubscribed_at', headerName: string, onServer = false) =>
    dateColumn<CampaignRecipient>({ field, headerName, hide: false, width: 170, sortable: onServer, filterable: onServer, formatDate: formatDateTime });
  if (isAppChannel(channel)) return [...(channel === 'NOTIFICATION' ? [pushColumn(t)] : []), moment('dismissed_at', t('marketing.campaigns.which.dismissed'))];
  if (channel !== 'WHATSAPP') return [moment('unsubscribed_at', t('marketing.campaigns.column.unsubscribed'), true)];
  return [
    moment('delivered_at', t('marketing.campaigns.column.delivered')),
    moment('replied_at', t('marketing.campaigns.which.replied')),
    moment('unsubscribed_at', t('marketing.campaigns.column.unsubscribed')),
    {
      field: 'cost',
      headerName: t('marketing.campaigns.column.cost'),
      type: 'number',
      width: 110,
      sortable: false,
      filterable: false,
      valueGetter: (row) => numbers.money(row.cost, currency),
    },
  ];
}

/** One row per person: who they are, whether it reached them, and everything they did with it. */
export function recipientColumns(args: Args): Column[] {
  const { t, numbers, currency, formatDateTime } = args;
  const moment = (field: 'sent_at' | 'opened_at' | 'clicked_at', headerName: string) =>
    dateColumn<CampaignRecipient>({ field, headerName, hide: false, width: 170, formatDate: formatDateTime });
  const figure = (field: 'open_count' | 'click_count' | 'conversions', headerName: string): Column => ({
    field,
    headerName,
    type: 'number',
    width: 110,
    valueGetter: (row) => numbers.count(row[field]),
  });
  return [
    ...who(t),
    ...(isAppChannel(args.channel) ? [] : [foundColumn(t)]),
    ...outcome(t),
    moment('sent_at', t('marketing.common.sent')),
    moment('opened_at', t('marketing.campaigns.column.opened')),
    figure('open_count', t('marketing.campaigns.detail.opens')),
    moment('clicked_at', t('marketing.common.clicked')),
    figure('click_count', t('marketing.campaigns.detail.clicks')),
    ...channelColumns(args),
    figure('conversions', t('marketing.campaigns.column.conversions')),
    {
      field: 'revenue',
      headerName: t('marketing.campaigns.column.revenue'),
      type: 'number',
      width: 120,
      valueGetter: (row) => numbers.money(row.revenue, currency),
    },
  ];
}
