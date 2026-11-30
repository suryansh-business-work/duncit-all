import { act, fireEvent, screen, within } from '@testing-library/react-native';
import { Linking } from 'react-native';
import { CAMPAIGN_CHANNELS, CAMPAIGN_EVENT_KINDS, type CampaignChannel } from '@duncit/utils';

import { displayDateTime } from '@/features/reminders/reminderTime';
import type { Lead } from '@/features/leads/useLead';
import * as docs from '@/graphql/leadCampaigns';
import { CrmAppUserLeadDocument } from '@/graphql/userLeads';
import { gqlRequest } from '@/services/graphql.client';
import { renderWithTheme } from '@/test-utils';
import { ApiError } from '@/utils/errors';
import { CampaignHistory } from '../campaigns/CampaignHistory';
import { ChannelMark, StepIcon } from '../campaigns/campaignIcons';
import { leadPaneFor, leadTabsFor } from '../lead/leadTabs';
import { UserLeadDetailScreen } from '../user-leads/UserLeadDetailScreen';

jest.mock('crm-telephony', () => ({ CrmTelephony: null }));
jest.mock('@/services/graphql.client', () => ({ gqlRequest: jest.fn() }));
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: jest.fn(), goBack: jest.fn(), setOptions: jest.fn() }),
  useRoute: () => ({ params: { id: 'u1' } }),
  useFocusEffect: (fn: () => void) =>
    jest.requireActual<typeof import('react')>('react').useEffect(fn, [fn]),
}));

/** Lead › Campaigns: the marketing campaigns a lead was part of, and what it did with each. */

const request = gqlRequest as jest.Mock;
const at = (minute: number) => `2026-11-20T10:${String(minute).padStart(2, '0')}:00.000Z`;
const shown = (minute: number) => displayDateTime(at(minute));

const recipient = (over: Record<string, unknown> = {}) => ({
  id: 'r1',
  person_type: 'VENUE_LEAD',
  address: 'owner@grandhall.in',
  status: 'SENT',
  reason_code: null,
  reason: '',
  sent_at: at(1),
  delivered_at: at(1),
  opened_at: null,
  open_count: 0,
  clicked_at: null,
  click_count: 0,
  replied_at: null,
  dismissed_at: null,
  unsubscribed_at: null,
  conversions: 0,
  revenue: 0,
  cost: 0,
  created_at: at(0),
  ...over,
});
const row = (over: Record<string, unknown> = {}) => ({
  id: 'r1',
  channel: 'EMAIL',
  campaign_id: 'c1',
  title: 'Host with us',
  campaign: {
    id: 'c1',
    description: 'Venues in Pune',
    state: 'SENT',
    audience: { kind: 'LIST', name: 'Pune venues' },
    scheduled_at: null,
    started_at: at(1),
    sent_at: at(4),
    ends_at: null,
    created_by: 'Ravi Kumar',
    error: null,
    stats: { currency: '₹' },
  },
  recipient: recipient(),
  ...over,
});
const event = (over: Record<string, unknown> = {}) => ({
  id: 'e1',
  kind: 'OPENED',
  source: 'PIXEL',
  at: at(5),
  url: '',
  platform: '',
  device_type: '',
  os: '',
  browser: '',
  country: '',
  region: '',
  city: '',
  ...over,
});
const SUMMARY = {
  campaigns: 3,
  sent: 2,
  opened: 1,
  clicked: 1,
  unsubscribed: 0,
  conversions: 1,
  revenue: 1499,
  last_at: at(1),
  by_channel: [
    { channel: 'EMAIL', count: 2 },
    { channel: 'WHATSAPP', count: 1 },
  ],
};

type Vars = { channels?: string[] | null; query?: { page: number } } & Record<string, unknown>;
let pages: (vars: Vars) => { rows: unknown[]; total: number };
let summary: () => typeof SUMMARY;
let events: () => unknown[];
const callsTo = (doc: unknown) => request.mock.calls.filter(([asked]) => asked === doc);

beforeEach(() => {
  jest.clearAllMocks();
  pages = () => ({ rows: [row()], total: 1 });
  summary = () => SUMMARY;
  events = () => [];
  request.mockImplementation(async (doc: unknown, vars: Vars) => {
    if (doc === docs.CrmAppLeadCampaignsDocument) return { leadCampaigns: pages(vars) };
    if (doc === docs.CrmAppLeadCampaignSummaryDocument) return { leadCampaignSummary: summary() };
    return { leadCampaignEvents: events() };
  });
});

const VENUE = { lead_type: 'VENUE_LEAD', lead_id: 'v1' } as const;
const open = async () => {
  renderWithTheme(<CampaignHistory person={VENUE} />);
  return screen.findByTestId('campaign-row-r1');
};
const press = (id: string) => act(async () => fireEvent.press(screen.getByTestId(id)));
const tile = (id: string) => screen.getByTestId(`stat-tile-campaign-${id}`).props['aria-label'];
const valueOf = (testID: string, text: string) =>
  within(screen.getByTestId(testID)).getByText(text);

describe('a lead’s campaigns', () => {
  it('are its own: the figures, the channels and a row per campaign', async () => {
    pages = () => ({
      rows: [
        row({
          recipient: recipient({
            opened_at: at(5),
            open_count: 2,
            clicked_at: at(6),
            click_count: 1,
          }),
        }),
      ],
      total: 1,
    });
    await open();
    expect(callsTo(docs.CrmAppLeadCampaignsDocument)[0][1]).toEqual({
      ...VENUE,
      channels: null,
      query: { page: 1, page_size: 25 },
    });
    expect(callsTo(docs.CrmAppLeadCampaignSummaryDocument)[0][1]).toEqual(VENUE);
    expect(tile('campaigns')).toBe('Campaigns: 3. 2 sent');
    expect(tile('opened')).toBe('Opened: 1. 50% of sent');
    expect(tile('revenue')).toBe('Revenue: ₹1,499.00. ');
    expect(tile('last')).toBe(`Last campaign: ${shown(1)}. `);
    expect(screen.getByText('All (3)')).toBeOnTheScreen();
    expect(screen.getByText('Email (2)')).toBeOnTheScreen();
    expect(screen.getByTestId('campaign-toggle-r1')).toHaveProp(
      'aria-label',
      `Host with us, Email · ${shown(1)} · Opened 2 times · 1 click, Sent, Clicked a link`,
    );
    expect(screen.getByTestId('campaign-toggle-r1')).toHaveProp('aria-expanded', false);
    expect(screen.getByText('Showing 1 of 1')).toBeOnTheScreen();
    expect(screen.queryByTestId('campaign-load-more')).toBeNull();
    // What it did with one is read only when that one is opened.
    expect(callsTo(docs.CrmAppLeadCampaignEventsDocument)).toHaveLength(0);
  });

  it('open to the facts, the links, every step and the campaign, and close again', async () => {
    const link = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    events = () => [
      event({
        device_type: 'MOBILE',
        os: 'Android',
        browser: 'Gmail',
        city: 'Pune',
        country: 'IN',
      }),
      event({ id: 'e2', kind: 'CLICKED', source: 'LINK', at: at(6), url: 'https://duncit.com/p' }),
      event({ id: 'e3', kind: 'CLICKED', source: 'LINK', at: at(8), url: 'https://duncit.com/p' }),
      event({ id: 'e4', kind: 'SHARED', source: 'PIGEON', at: at(9) }),
    ];
    await open();
    await press('campaign-toggle-r1');
    expect(callsTo(docs.CrmAppLeadCampaignEventsDocument)[0][1]).toEqual({
      ...VENUE,
      recipient_id: 'r1',
    });
    expect(screen.getByTestId('campaign-toggle-r1')).toHaveProp('aria-expanded', true);
    expect(valueOf('campaign-fact-address', 'Email')).toBeOnTheScreen();
    expect(valueOf('campaign-fact-address', 'owner@grandhall.in')).toBeOnTheScreen();
    expect(valueOf('campaign-fact-person', 'Venue lead')).toBeOnTheScreen();
    expect(valueOf('campaign-fact-unsubscribed', '—')).toBeOnTheScreen();

    await screen.findByTestId('campaign-timeline');
    const links = screen.getAllByTestId('campaign-link');
    expect(links).toHaveLength(1);
    expect(
      within(links[0] as never).getByText(`Clicked 2 times, last ${shown(8)}`),
    ).toBeOnTheScreen();
    fireEvent.press(within(links[0] as never).getByText('https://duncit.com/p'));
    expect(link).toHaveBeenCalledWith('https://duncit.com/p');

    const opened = within(screen.getByTestId('campaign-step-OPENED'));
    expect(opened.getByText(`${shown(5)} · Phone · Android · Gmail · Pune, IN`)).toBeOnTheScreen();
    expect(opened.getByText('Known from the open pixel')).toBeOnTheScreen();
    const clicked = screen.getAllByTestId('campaign-step-CLICKED');
    expect(clicked).toHaveLength(2);
    // A link that was followed is how it is known.
    expect(within(clicked[0] as never).queryByText(/Known from/)).toBeNull();
    // A step and a source this build does not know are still shown, and not explained.
    const shared = within(screen.getByTestId('campaign-step-SHARED'));
    expect(shared.getByText('Unknown')).toBeOnTheScreen();
    expect(shared.queryByText(/Known from/)).toBeNull();

    expect(valueOf('campaign-about-state', 'Sent')).toBeOnTheScreen();
    expect(valueOf('campaign-about-audience', 'Pune venues')).toBeOnTheScreen();
    expect(valueOf('campaign-about-createdBy', 'Ravi Kumar')).toBeOnTheScreen();

    await press('campaign-toggle-r1');
    expect(screen.queryByTestId('campaign-details-r1')).toBeNull();
  });

  it('of a WhatsApp message read in its own words, with a cost in its money', async () => {
    pages = () => ({
      rows: [
        row({
          channel: 'WHATSAPP',
          title: '',
          campaign: { ...row().campaign, stats: { currency: 'AED ' } },
          recipient: recipient({ opened_at: at(5), open_count: 1, cost: 0.8631 }),
        }),
      ],
      total: 1,
    });
    await open();
    expect(screen.getByText('Campaign with no name')).toBeOnTheScreen();
    expect(screen.getByText(`WhatsApp · ${shown(1)} · Read once`)).toBeOnTheScreen();
    expect(tile('revenue')).toBe('Revenue: AED 1,499.00. ');
    await press('campaign-toggle-r1');
    expect(screen.getByText('First read')).toBeOnTheScreen();
    expect(valueOf('campaign-fact-cost', 'AED 0.86')).toBeOnTheScreen();
    // Nothing recorded each time, but its own row remembers the first.
    expect(await screen.findByTestId('campaign-step-OPENED')).toBeOnTheScreen();
    expect(screen.queryByText('Links they clicked')).toBeNull();
  });

  it('say why one did not reach it, and ask nothing about what it could not have done', async () => {
    pages = () => ({
      rows: [
        row({
          campaign: null,
          recipient: recipient({
            status: 'SKIPPED',
            reason_code: 'OPTED_OUT',
            sent_at: null,
            delivered_at: null,
          }),
        }),
        row({
          id: 'r2',
          recipient: recipient({
            id: 'r2',
            status: 'FAILED',
            reason: '550 mailbox full',
            sent_at: null,
            delivered_at: null,
          }),
        }),
      ],
      total: 2,
    });
    await open();
    expect(
      screen.getByText(`Email · ${shown(0)} · Asked not to get marketing messages`),
    ).toBeOnTheScreen();
    await press('campaign-toggle-r1');
    expect(screen.getByText('Left out: Asked not to get marketing messages.')).toBeOnTheScreen();
    expect(screen.getByText(/This campaign is no longer kept/)).toBeOnTheScreen();
    expect(screen.queryByText('Everything they did')).toBeNull();
    expect(callsTo(docs.CrmAppLeadCampaignEventsDocument)).toHaveLength(0);

    await press('campaign-toggle-r2');
    expect(screen.getByText('Could not be sent: 550 mailbox full')).toBeOnTheScreen();
    expect(await screen.findByText('They have not done anything with it yet.')).toBeOnTheScreen();
  });

  it('are narrowed to one channel, and back to all', async () => {
    pages = ({ channels }) => (channels ? { rows: [], total: 0 } : { rows: [row()], total: 1 });
    await open();
    await press('campaign-filter-WHATSAPP');
    expect(await screen.findByText('No campaigns on this channel')).toBeOnTheScreen();
    expect(screen.getByText('Pick another channel, or All.')).toBeOnTheScreen();
    expect(callsTo(docs.CrmAppLeadCampaignsDocument).at(-1)?.[1]).toMatchObject({
      channels: ['WHATSAPP'],
    });
    await press('campaign-filter-ALL');
    expect(await screen.findByTestId('campaign-row-r1')).toBeOnTheScreen();
    // The figures are of every channel: they are not asked for again.
    expect(callsTo(docs.CrmAppLeadCampaignSummaryDocument)).toHaveLength(1);
  });

  it('come a page at a time, each campaign once', async () => {
    const many = Array.from({ length: 25 }, (_, index) =>
      row({ id: `r${index + 1}`, title: `Campaign ${index + 1}` }),
    );
    pages = ({ query }) =>
      query?.page === 2
        ? { rows: [many[24], row({ id: 'r26', title: 'Campaign 26' })], total: 27 }
        : { rows: many, total: 27 };
    await open();
    expect(screen.getByText('Showing 25 of 27')).toBeOnTheScreen();
    await press('campaign-load-more');
    expect(await screen.findByText('Campaign 26')).toBeOnTheScreen();
    expect(screen.getAllByText('Campaign 25')).toHaveLength(1);
    expect(screen.getByText('Showing 26 of 27')).toBeOnTheScreen();
    expect(screen.queryByTestId('campaign-load-more')).toBeNull();
  });

  it('are none yet for a lead no campaign was for', async () => {
    pages = () => ({ rows: [], total: 0 });
    summary = () => ({ ...SUMMARY, campaigns: 0, sent: 0, by_channel: [] });
    renderWithTheme(<CampaignHistory person={VENUE} />);
    expect(await screen.findByText('No campaigns yet')).toBeOnTheScreen();
    expect(screen.queryByTestId('campaign-filter-ALL')).toBeNull();
  });

  it('say what could not be read, and read it all again', async () => {
    let down = true;
    const answer = <T,>(value: T): T => {
      if (down) throw new ApiError('The server is resting', 500);
      return value;
    };
    pages = () => answer({ rows: [row()], total: 1 });
    summary = () => answer(SUMMARY);
    renderWithTheme(<CampaignHistory person={VENUE} />);
    expect(await screen.findByText('The server is resting')).toBeOnTheScreen();
    expect(screen.getByText('The figures could not be loaded.')).toBeOnTheScreen();
    down = false;
    await press('state-retry');
    expect(await screen.findByTestId('campaign-row-r1')).toBeOnTheScreen();
    expect(tile('campaigns')).toBe('Campaigns: 3. 2 sent');
    expect(screen.queryByText('The server is resting')).toBeNull();
  });

  it('are refused to a seat without access, in words', async () => {
    pages = () => {
      throw new ApiError('Access Denied', 200, { code: 'FORBIDDEN' });
    };
    renderWithTheme(<CampaignHistory person={VENUE} />);
    expect(await screen.findByText('You cannot see this person’s campaigns')).toBeOnTheScreen();
    expect(screen.queryByText('Access Denied')).toBeNull();
    expect(screen.queryByTestId('lead-campaigns')).toBeNull();
  });

  it('can be asked again what it did with one, when that could not be read', async () => {
    let down = true;
    events = () => {
      if (down) throw new ApiError('That campaign is not one of theirs', 404);
      return [event()];
    };
    await open();
    await press('campaign-toggle-r1');
    expect(await screen.findByText('That campaign is not one of theirs')).toBeOnTheScreen();
    down = false;
    await press('state-retry');
    expect(await screen.findByTestId('campaign-step-OPENED')).toBeOnTheScreen();
  });
});

describe('where the tab is', () => {
  const KINDS = [
    'VENUE_LEAD',
    'HOST_LEAD',
    'ECOMM_LEAD',
    'CREATOR_LEAD',
    'COMMUNITY_LEAD',
  ] as const;

  it.each(KINDS)('on a %s it comes right before Communications, for that lead', async (kind) => {
    const tabs = leadTabsFor(kind);
    expect(tabs.indexOf('campaigns')).toBe(tabs.indexOf('communications') - 1);
    const Pane = leadPaneFor(kind, 'campaigns');
    if (!Pane) throw new Error('no pane');
    renderWithTheme(
      <Pane
        kind={kind}
        id="lead-1"
        lead={{ contacts: [] } as unknown as Lead}
        onChanged={jest.fn()}
      />,
    );
    expect(await screen.findByTestId('campaign-row-r1')).toBeOnTheScreen();
    expect(callsTo(docs.CrmAppLeadCampaignsDocument)[0][1]).toMatchObject({
      lead_type: kind,
      lead_id: 'lead-1',
    });
  });

  it('on a WhatsApp lead it shows that lead’s campaigns', async () => {
    const answered = request.getMockImplementation() as (doc: unknown, vars: Vars) => unknown;
    const lead = {
      id: 'u1',
      phone: '919811000001',
      name: 'Asha',
      tags: [],
      ai_tags: [],
      list_ids: [],
      source_groups: [],
      source_communities: [],
      stage: 'NEW',
      number_status: 'UNKNOWN',
    };
    request.mockImplementation(async (doc: unknown, vars: Vars) =>
      doc === CrmAppUserLeadDocument ? { waUserLead: lead } : answered(doc, vars),
    );
    renderWithTheme(<UserLeadDetailScreen />);
    await screen.findByTestId('user-lead-tab-campaigns');
    await press('user-lead-tab-campaigns');
    expect(await screen.findByTestId('campaign-row-r1')).toBeOnTheScreen();
    expect(callsTo(docs.CrmAppLeadCampaignsDocument)[0][1]).toMatchObject({
      lead_type: 'WA_USER_LEAD',
      lead_id: 'u1',
    });
  });
});

describe('the marks', () => {
  it('every channel and every step has one, and so does one this build does not know', () => {
    const channels = [...CAMPAIGN_CHANNELS, 'TELEGRAM' as CampaignChannel];
    const { unmount } = renderWithTheme(
      <>
        {channels.map((channel) => (
          <ChannelMark key={channel} channel={channel} />
        ))}
      </>,
    );
    for (const channel of channels) {
      expect(
        screen.getByTestId(`campaign-channel-${channel}`, { includeHiddenElements: true }),
      ).toBeOnTheScreen();
    }
    unmount();
    const { toJSON } = renderWithTheme(
      <>
        {['SENT', ...CAMPAIGN_EVENT_KINDS, 'SHARED'].map((kind) => (
          <StepIcon key={kind} kind={kind} tone="default" />
        ))}
      </>,
    );
    const drawn = toJSON();
    expect(Array.isArray(drawn) ? drawn : [drawn]).toHaveLength(CAMPAIGN_EVENT_KINDS.length + 2);
  });
});
