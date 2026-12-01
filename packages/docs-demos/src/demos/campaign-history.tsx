import { useState } from 'react';
import { CampaignHistoryView, CampaignStory, type CampaignEventFields, type PersonCampaign, type PersonCampaignSummary } from '@duncit/campaign-history';
import { campaignClickedLinks, campaignOutcome, campaignRecipientFacts, campaignStory, type CampaignChannel } from '@duncit/utils';
import { defineDemo, defineDemos } from '../types';

/** A person's page as the server answers it: the figures, the campaigns, and what they did with each. */
interface HistoryMock {
  summary: PersonCampaignSummary;
  rows: PersonCampaign[];
  events: Record<string, CampaignEventFields[]>;
}

const nothing = () => undefined;

function History({ mock }: Readonly<{ mock: HistoryMock }>) {
  const [channel, setChannel] = useState<CampaignChannel | null>(null);
  const rows = mock.rows.filter((row) => channel === null || row.channel === channel);
  return (
    <CampaignHistoryView
      summary={mock.summary}
      summaryFailed={false}
      rows={rows}
      total={rows.length}
      loading={false}
      refused={false}
      error={null}
      hasMore={false}
      loadingMore={false}
      moreError={null}
      onLoadMore={nothing}
      onRetry={nothing}
      channel={channel}
      onChannel={setChannel}
      renderStory={(row) => <CampaignStory recipient={row.recipient} events={mock.events[row.id] ?? []} channel={row.channel} />}
    />
  );
}

const unknownVisitor = { platform: '', device_type: '', os: '', browser: '', country: '', region: '', city: '' };

const MOCK: HistoryMock = {
  summary: {
    campaigns: 3,
    sent: 2,
    opened: 2,
    clicked: 1,
    unsubscribed: 0,
    conversions: 1,
    revenue: 1499,
    last_at: '2026-11-21T05:30:00.000Z',
    by_channel: [
      { channel: 'EMAIL', count: 2 },
      { channel: 'WHATSAPP', count: 1 },
    ],
  },
  rows: [
    {
      id: '67401b2e9c3f4a0012ab7f01',
      channel: 'EMAIL',
      campaign_id: '67400c1d9c3f4a0012ab7e10',
      title: 'Weekend pods in Pune',
      campaign: {
        id: '67400c1d9c3f4a0012ab7e10',
        description: 'Members in Pune who have not booked for a month',
        state: 'SENT',
        audience: { kind: 'LIST', name: 'Pune members, quiet for 30 days' },
        started_at: '2026-11-21T05:30:00.000Z',
        sent_at: '2026-11-21T05:42:00.000Z',
        created_by: 'Ravi Kumar',
        stats: { currency: '₹' },
      },
      recipient: {
        id: '67401b2e9c3f4a0012ab7f01',
        person_type: 'USER',
        address: 'asha.rao@example.com',
        status: 'SENT',
        reason: '',
        sent_at: '2026-11-21T05:31:10.000Z',
        delivered_at: '2026-11-21T05:31:10.000Z',
        opened_at: '2026-11-21T07:02:41.000Z',
        open_count: 2,
        clicked_at: '2026-11-21T07:03:05.000Z',
        click_count: 2,
        conversions: 1,
        revenue: 1499,
        cost: 0,
        created_at: '2026-11-21T05:30:00.000Z',
      },
    },
    {
      id: '673f0a019c3f4a0012ab6c22',
      channel: 'WHATSAPP',
      campaign_id: '673f08ee9c3f4a0012ab6b01',
      title: 'Diwali offer',
      campaign: {
        id: '673f08ee9c3f4a0012ab6b01',
        description: '',
        state: 'SENT',
        audience: { kind: 'ALL_USERS', name: '' },
        started_at: '2026-11-18T10:00:00.000Z',
        sent_at: '2026-11-18T10:20:00.000Z',
        created_by: 'Meera Shah',
        stats: { currency: '₹' },
      },
      recipient: {
        id: '673f0a019c3f4a0012ab6c22',
        person_type: 'USER',
        address: '+919876543210',
        status: 'SENT',
        reason: '',
        sent_at: '2026-11-18T10:04:00.000Z',
        delivered_at: '2026-11-18T10:04:03.000Z',
        opened_at: '2026-11-18T13:15:00.000Z',
        open_count: 1,
        click_count: 0,
        conversions: 0,
        revenue: 0,
        cost: 0.8631,
        created_at: '2026-11-18T10:00:00.000Z',
      },
    },
    {
      id: '673a77c19c3f4a0012ab5511',
      channel: 'EMAIL',
      campaign_id: '673a70a09c3f4a0012ab5400',
      title: 'New clubs this month',
      campaign: null,
      recipient: {
        id: '673a77c19c3f4a0012ab5511',
        person_type: 'USER',
        address: 'asha.rao@example.com',
        status: 'SKIPPED',
        reason_code: 'RECENTLY_MESSAGED',
        reason: '',
        open_count: 0,
        click_count: 0,
        conversions: 0,
        revenue: 0,
        cost: 0,
        created_at: '2026-11-14T09:00:00.000Z',
      },
    },
  ],
  events: {
    '67401b2e9c3f4a0012ab7f01': [
      { ...unknownVisitor, id: 'e1', kind: 'OPENED', source: 'PIXEL', at: '2026-11-21T07:02:41.000Z', url: '', device_type: 'MOBILE', os: 'Android', browser: 'Chrome', city: 'Pune', region: 'MH', country: 'IN' },
      { ...unknownVisitor, id: 'e2', kind: 'CLICKED', source: 'LINK', at: '2026-11-21T07:03:05.000Z', url: 'https://duncit.com/pods?city=pune', device_type: 'MOBILE', os: 'Android', browser: 'Chrome', city: 'Pune', region: 'MH', country: 'IN' },
      { ...unknownVisitor, id: 'e3', kind: 'CLICKED', source: 'LINK', at: '2026-11-21T18:20:12.000Z', url: 'https://duncit.com/pods?city=pune', device_type: 'DESKTOP', os: 'Windows', browser: 'Edge', city: 'Pune', region: 'MH', country: 'IN' },
    ],
  },
};

export default defineDemos('campaign-history', [
  defineDemo<HistoryMock>({
    id: 'campaign-history',
    title: 'Every campaign one person was part of',
    note: 'Open a campaign: its links and steps come from events, under the id of the row. Change a status to SKIPPED with a reason_code, or the channel to POPUP, and the facts and words follow. The WhatsApp message has no events, so its steps are the ones its own row remembers.',
    mock: MOCK,
    render: (mock) => <History mock={mock} />,
    compute: (mock) => ({
      'campaignOutcome of each': mock.rows.map((row) => campaignOutcome(row.recipient, row.channel)?.labelKey ?? 'nothing'),
      'campaignRecipientFacts of the first': campaignRecipientFacts(mock.rows[0].recipient, mock.rows[0].channel).map((fact) => `${fact.id}: ${fact.value}`),
      'campaignClickedLinks of the first': campaignClickedLinks(mock.events[mock.rows[0].id] ?? []),
      'campaignStory of the WhatsApp message': campaignStory(mock.rows[1].recipient, [], 'WHATSAPP').map((item) => `${item.kind} at ${item.at}`),
    }),
  }),
]);
