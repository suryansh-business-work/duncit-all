import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MockedResponse } from '@apollo/client/testing';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { WebsiteCampaign, WebsiteExperiencePermission, WebsiteOccasion } from '@duncit/gql-types';
import { renderCampaigns, settled, whereabouts } from '../campaign-testkit';
import {
  activeMock,
  ALL_PERMISSIONS,
  answer,
  conflictsMock,
  EDITOR_PERMISSIONS,
  healthMock,
  makeCampaign,
  makeCampaignComponent,
  makeConflict,
  makeEntry,
  makeLog,
  makeOccasion,
  makeOccasionComponent,
  makeSettings,
  permissionsMock,
  refuse,
  settingsMock,
  sitesMock,
} from '../mocks/website-experience.mock';

vi.mock('@duncit/table', async () => (await import('../mocks/competitors.mock')).competitorTable());
const toasts = vi.hoisted(() => ({ notifyError: vi.fn(), notifySuccess: vi.fn() }));
vi.mock('@duncit/dialogs', async (importOriginal) => ({ ...(await importOriginal<typeof import('@duncit/dialogs')>()), ...toasts }));
vi.mock('../../src/components/DateTimeField', async () => ({ default: (await import('../mocks/website-fields.mock')).MomentBox }));

import WebsiteCampaignsPage from '../../src/pages/website-campaigns';
import * as C from '../../src/pages/website-campaigns/queries';
import WebsiteOccasionsPage from '../../src/pages/website-occasions';
import * as O from '../../src/pages/website-occasions/queries';
import {
  EXPERIENCE_ACTIVE,
  EXPERIENCE_CONFLICTS,
  EXPERIENCE_HEALTH,
  EXPERIENCE_PERMISSIONS,
  EXPERIENCE_SETTINGS,
  EXPERIENCE_SITES,
  SET_EXPERIENCE_SWITCH,
  UPDATE_EXPERIENCE_SAFEGUARDS,
} from '../../src/pages/website-experience/queries';

/** The two systems' main pages: what their tabs show, and what they let a person do. */

type Asked = Record<string, unknown>[];
const open = (page: 'campaigns' | 'occasions', mocks: MockedResponse[], search = '', held: readonly WebsiteExperiencePermission[] = ALL_PERMISSIONS) =>
  renderCampaigns(page === 'campaigns' ? <WebsiteCampaignsPage /> : <WebsiteOccasionsPage />, { mocks: [...mocks, permissionsMock(held), sitesMock()], entry: `/${page}/website${search}` });

const campaignOverview = (over: Record<string, unknown> = {}) =>
  answer(C.WEBSITE_CAMPAIGN_OVERVIEW, {
    websiteCampaignOverview: {
      __typename: 'WebsiteCampaignOverview',
      draft: 4,
      scheduled: 2,
      active: 3,
      paused: 1,
      expired: 6,
      archived: 5,
      impressions_30d: 12000,
      clicks_30d: 840,
      conversions_30d: 96,
      running: [],
      upcoming: [],
      ending: [],
      ...over,
    },
  });
const occasionOverview = (over: Record<string, unknown> = {}) =>
  answer(O.WEBSITE_OCCASION_OVERVIEW, {
    websiteOccasionOverview: {
      __typename: 'WebsiteOccasionOverview',
      draft: 1,
      scheduled: 2,
      active: 1,
      paused: 0,
      expired: 3,
      archived: 0,
      eligible_visits_30d: 25000,
      impressions_30d: 18000,
      interactions_30d: 420,
      running: [],
      upcoming: [],
      ...over,
    },
  });
const campaignRows = (rows: WebsiteCampaign[], asked: Asked = []) => answer(C.WEBSITE_CAMPAIGNS_TABLE, { websiteCampaignsTable: { __typename: 'WebsiteCampaignTablePage', total: rows.length, page: 1, page_size: 25, rows } }, asked);
const occasionRows = (rows: WebsiteOccasion[], asked: Asked = []) => answer(O.WEBSITE_OCCASIONS_TABLE, { websiteOccasionsTable: { __typename: 'WebsiteOccasionTablePage', total: rows.length, page: 1, page_size: 25, rows } }, asked);
const typesMock = () => answer(O.WEBSITE_OCCASION_TYPES, { websiteOccasionTypes: [{ __typename: 'WebsiteOccasionType', key: 'DIWALI', name: 'Diwali', movable: true }] });
const dialog = async () => within(await screen.findByRole('dialog'));
const pickOption = async (label: string, option: string) => {
  fireEvent.mouseDown(screen.getByRole('combobox', { name: label }));
  fireEvent.click(await screen.findByRole('option', { name: option }));
};

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
});
afterEach(settled);

describe('the page', () => {
  it('has a tab for each part of campaigns, and the way to a new one', async () => {
    open('campaigns', [campaignOverview(), settingsMock(), healthMock()]);
    expect(await screen.findByRole('heading', { name: 'Website Campaigns' })).toBeInTheDocument();
    expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual(['Overview', 'All Campaigns', 'Calendar', 'Placements', 'Templates', 'Analytics', 'Activity Logs']);
    expect(screen.getByRole('link', { name: 'New website campaign' })).toHaveAttribute('href', '/campaigns/website/new');
    fireEvent.click(screen.getByRole('tab', { name: 'Templates' }));
    expect(whereabouts()).toBe('/campaigns/website?selectedtab=templates');
    await settled();
  });

  it('has a tab for each part of occasions', async () => {
    open('occasions', [occasionOverview(), settingsMock(), healthMock()]);
    expect(await screen.findByRole('heading', { name: 'Website Occasions' })).toBeInTheDocument();
    expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual(['Overview', 'All Occasions', 'Occasion Calendar', 'Templates', 'Analytics', 'Activity Logs']);
    expect(screen.getByRole('link', { name: 'New website occasion' })).toHaveAttribute('href', '/occasions/website/new');
    await settled();
  });

  it('offers nothing new to somebody who only reads, and no figures without that permission', async () => {
    const { unmount } = open('campaigns', [], '?selectedtab=analytics', ['CAMPAIGN_VIEW']);
    expect(await screen.findByTestId('no-access')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Analytics' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'New website campaign' })).not.toBeInTheDocument();
    unmount();
    open('occasions', [], '?selectedtab=analytics', ['OCCASION_VIEW']);
    expect(await screen.findByTestId('no-access')).toBeInTheDocument();
  });

  it('is not shown to somebody without access to it', async () => {
    const { unmount } = open('campaigns', [], '', ['OCCASION_VIEW']);
    expect(await screen.findByTestId('no-access')).toBeInTheDocument();
    expect(screen.queryByRole('tab')).not.toBeInTheDocument();
    unmount();
    open('occasions', [], '', ['CAMPAIGN_VIEW']);
    expect(await screen.findByTestId('no-access')).toBeInTheDocument();
  });

  it('says when it is not known what the person may do', async () => {
    renderCampaigns(<WebsiteCampaignsPage />, { mocks: [refuse(EXPERIENCE_PERMISSIONS, 'Signed out')], entry: '/campaigns/website' });
    expect(await screen.findByText('Signed out')).toBeInTheDocument();
  });
});

describe('the overview', () => {
  it('counts campaigns, and says what runs, what comes and what ends', async () => {
    open('campaigns', [
      campaignOverview({
        running: [makeCampaign({ id: 'c2', name: 'Referral bar', status: 'ACTIVE', sites: ['MAIN', 'ADS'] })],
        upcoming: [makeCampaign({ id: 'c3', name: 'New year', status: 'SCHEDULED', starts_at: '2026-12-31T18:30:00.000Z' }), makeCampaign({ id: 'c5', name: 'No date', status: 'SCHEDULED' })],
        ending: [makeCampaign({ id: 'c4', name: 'Winter', status: 'ACTIVE', ends_at: '2026-12-12T18:30:00.000Z' })],
      }),
      settingsMock(),
      healthMock(),
    ]);
    const running = within(await screen.findByRole('list', { name: 'Running now' }));
    expect(running.getByRole('link', { name: 'Referral bar' })).toHaveAttribute('href', '/campaigns/website/c2');
    expect(running.getByText('Duncit Main Website, Duncit Ads · Until it is paused')).toBeInTheDocument();
    const next = within(screen.getByRole('list', { name: 'Next to start' }));
    expect(next.getByText('Duncit Main Website · Starts 1 Jan 2027 · 00:00')).toBeInTheDocument();
    expect(next.getByText('Duncit Main Website')).toBeInTheDocument();
    expect(within(screen.getByRole('list', { name: 'Next to end' })).getByText('Duncit Main Website · Ends 13 Dec 2026 · 00:00')).toBeInTheDocument();
    for (const figure of ['12,000', '840', '96']) expect(screen.getByText(figure)).toBeInTheDocument();
  });

  it('says when nothing runs, comes or ends', async () => {
    open('campaigns', [campaignOverview(), settingsMock(), healthMock()]);
    expect(await screen.findByText('No website campaign is running.')).toBeInTheDocument();
    for (const text of ['No website campaign is scheduled.', 'None has an end ahead.']) expect(screen.getByText(text)).toBeInTheDocument();
  });

  it('counts occasions, and says what shows and what comes', async () => {
    open('occasions', [
      occasionOverview({ running: [makeOccasion({ status: 'ACTIVE' }), makeOccasion({ id: 'o4', name: 'Between years', status: 'ACTIVE', current_window: null })], upcoming: [makeOccasion({ id: 'o2', name: 'Holi', status: 'SCHEDULED' }), makeOccasion({ id: 'o3', name: 'Undated', status: 'SCHEDULED', current_window: null })] }),
      settingsMock(),
      healthMock(),
    ]);
    const running = within(await screen.findByRole('list', { name: 'Running now' }));
    expect(running.getByRole('link', { name: 'Diwali lights' })).toHaveAttribute('href', '/occasions/website/o1');
    expect(running.getByText('Duncit Main Website · Ends 31 Oct 2027 · 00:00')).toBeInTheDocument();
    expect(running.getByText('Duncit Main Website')).toBeInTheDocument();
    const next = within(screen.getByRole('list', { name: 'Next to start' }));
    expect(next.getByText('Duncit Main Website · Starts 29 Oct 2027 · 00:00')).toBeInTheDocument();
    expect(screen.getByText('25,000')).toBeInTheDocument();
  });

  it('says when it could not be counted, and still shows the rest', async () => {
    const { unmount } = open('campaigns', [refuse(C.WEBSITE_CAMPAIGN_OVERVIEW, 'Counting failed'), settingsMock(), healthMock()]);
    expect(await screen.findByText('Counting failed')).toBeInTheDocument();
    expect(await screen.findByTestId('emergency-switch')).toBeInTheDocument();
    unmount();
    open('occasions', [refuse(O.WEBSITE_OCCASION_OVERVIEW, 'Counting failed'), settingsMock(), refuse(EXPERIENCE_HEALTH, 'No health')]);
    expect(await screen.findByText('Counting failed')).toBeInTheDocument();
    expect(await screen.findByText('No health')).toBeInTheDocument();
  });

  it('shows how each website draws, and the places no visitor reported', async () => {
    open('campaigns', [campaignOverview(), settingsMock(), healthMock()]);
    const health = within(await screen.findByRole('region', { name: 'Websites' }));
    const [main, ads] = await health.findAllByTestId('table-row');
    expect(within(main).getByTestId('cell-site')).toHaveTextContent('Duncit Main Website');
    expect(within(main).getByTestId('cell-loads_today')).toHaveTextContent('412');
    expect(within(main).getByTestId('cell-last_error')).toHaveTextContent('No picture (20 Nov 2026 · 11:30)');
    expect(within(main).getByTestId('cell-slots')).toHaveTextContent('Footer');
    expect(within(ads).getByTestId('cell-last_error')).toHaveTextContent('—');
    expect(within(ads).getByTestId('cell-slots')).toHaveTextContent('—');
  });
});

describe('a website that failed', () => {
  it('says what broke, though not when if nobody knows', async () => {
    const health = answer(EXPERIENCE_HEALTH, { websiteExperienceHealth: [{ __typename: 'WebsiteExperienceHealth', site: 'MAIN', loads_today: 1, render_errors_today: 1, last_error: 'No picture', last_error_at: null, slots: [] }] });
    open('campaigns', [campaignOverview(), settingsMock(), health]);
    expect(await screen.findByTestId('cell-last_error')).toHaveTextContent('No picture (—)');
  });
});

describe('the emergency switch', () => {
  it('takes every campaign off the websites, with the reason said', async () => {
    const asked: Asked = [];
    const settings = [settingsMock({}, 1), answer(EXPERIENCE_SETTINGS, { websiteExperienceSettings: makeSettings({ campaigns: { __typename: 'WebsiteExperienceSwitch', enabled: false, reason: 'Wrong price', changed_by: 'Ravi', changed_at: '2026-12-01T06:00:00.000Z' } }) })];
    open('campaigns', [campaignOverview(), ...settings, healthMock(), answer(SET_EXPERIENCE_SWITCH, { setWebsiteExperienceSwitch: makeSettings() }, asked)]);
    expect(await screen.findByTestId('emergency-switch')).toHaveTextContent('On: what is live shows on the websites.');
    expect(screen.getByText('At most 2 interruptions in a visit, 30 seconds apart.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Turn off' }));
    const ask = await dialog();
    expect(ask.getByText('Turn everything off?')).toBeInTheDocument();
    fireEvent.click(ask.getByRole('button', { name: 'Turn off' }));
    expect(await ask.findByText('Say why, in at least 3 characters.')).toBeInTheDocument();
    fireEvent.change(ask.getByRole('textbox', { name: /Why/ }), { target: { value: ' Wrong price ' } });
    fireEvent.click(ask.getByRole('button', { name: 'Turn off' }));
    await waitFor(() => expect(asked).toEqual([{ kind: 'CAMPAIGN', enabled: false, reason: 'Wrong price' }]));
    await waitFor(() => expect(screen.getByTestId('emergency-switch')).toHaveTextContent('Off: nothing of this shows on any website.Wrong price (Ravi, 1 Dec 2026 · 11:30)'));
    expect(toasts.notifySuccess).toHaveBeenCalledWith('Turned off on all websites.');
  });

  it('puts occasions back, and stays open with what was refused', async () => {
    const asked: Asked = [];
    open('occasions', [occasionOverview(), settingsMock(), healthMock(), refuse(SET_EXPERIENCE_SWITCH, 'Only a manager may.'), answer(SET_EXPERIENCE_SWITCH, { setWebsiteExperienceSwitch: makeSettings() }, asked)]);
    expect(await screen.findByTestId('emergency-switch')).toHaveTextContent('Wrong colours (Asha, 20 Nov 2026 · 11:30)');
    fireEvent.click(screen.getByRole('button', { name: 'Turn on' }));
    const ask = await dialog();
    fireEvent.change(ask.getByRole('textbox', { name: /Why/ }), { target: { value: 'Fixed' } });
    fireEvent.click(ask.getByRole('button', { name: 'Turn on' }));
    expect(await ask.findByText('Only a manager may.')).toBeInTheDocument();
    expect(toasts.notifySuccess).not.toHaveBeenCalled();
    fireEvent.click(ask.getByRole('button', { name: 'Turn on' }));
    await waitFor(() => expect(asked).toEqual([{ kind: 'OCCASION', enabled: true, reason: 'Fixed' }]));
    await waitFor(() => expect(toasts.notifySuccess).toHaveBeenCalledWith('Turned on.'));
  });

  it('is left as it is on a cancel, and is not an editor’s to press', async () => {
    const { unmount } = open('campaigns', [campaignOverview(), settingsMock(), healthMock()]);
    fireEvent.click(await screen.findByRole('button', { name: 'Turn off' }));
    fireEvent.click((await dialog()).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    unmount();
    open('campaigns', [campaignOverview(), settingsMock(), healthMock()], '', EDITOR_PERMISSIONS);
    expect(await screen.findByTestId('emergency-switch')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Turn off' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Visitor safeguards' })).not.toBeInTheDocument();
  });

  it('says when it could not be read', async () => {
    open('campaigns', [campaignOverview(), refuse(EXPERIENCE_SETTINGS, 'No settings'), healthMock()]);
    expect(await screen.findByText('No settings')).toBeInTheDocument();
  });

  it('is beside how often a visitor may be interrupted', async () => {
    const asked: Asked = [];
    open('campaigns', [campaignOverview(), settingsMock(), healthMock(), refuse(UPDATE_EXPERIENCE_SAFEGUARDS, 'Try again'), answer(UPDATE_EXPERIENCE_SAFEGUARDS, { updateWebsiteExperienceSafeguards: makeSettings() }, asked)]);
    fireEvent.click(await screen.findByRole('button', { name: 'Visitor safeguards' }));
    const ask = await dialog();
    fireEvent.change(ask.getByRole('spinbutton', { name: /Seconds between/ }), { target: { value: '60' } });
    fireEvent.change(ask.getByRole('spinbutton', { name: /Most interruptions/ }), { target: { value: '0' } });
    fireEvent.click(ask.getByRole('button', { name: 'Save' }));
    expect(await ask.findByText('Try again')).toBeInTheDocument();
    fireEvent.click(ask.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(asked).toEqual([{ input: { cooldown_seconds: 60, max_intrusive: 0 } }]));
    await waitFor(() => expect(toasts.notifySuccess).toHaveBeenCalledWith('The safeguards are saved.'));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });
});

describe('the list of campaigns', () => {
  it('is read from the server, and says what each shows, where and when', async () => {
    const asked: Asked = [];
    const components = [makeCampaignComponent(), makeCampaignComponent({ id: 'comp-bar-2' }), makeCampaignComponent({ id: 'comp-pop-1', type: 'PROMO_POPUP', placement: 'POPUP', enabled: false })];
    open('campaigns', [campaignRows([makeCampaign({ components, status: 'ACTIVE', live_version: 2, starts_at: '2026-12-01T06:00:00.000Z', ends_at: '2026-12-05T06:00:00.000Z' }), makeCampaign({ id: 'c2', name: 'Empty', components: [] })], asked)], '?selectedtab=all');
    const [row, other] = await screen.findAllByTestId('table-row');
    expect(asked[0]).toMatchObject({ query: { sort_by: 'updated_at', sort_dir: 'desc' } });
    expect(within(row).getByRole('link', { name: 'Diwali offer' })).toHaveAttribute('href', '/campaigns/website/c1');
    expect(within(row).getByText('Unpublished changes')).toBeInTheDocument();
    expect(within(row).getByTestId('cell-status')).toHaveTextContent('Active');
    expect(within(row).getByTestId('cell-objective')).toHaveTextContent('Offer');
    expect(within(row).getByTestId('cell-sites')).toHaveTextContent('Duncit Main Website');
    // Each type once, and only what is on.
    expect(within(row).getByTestId('cell-component_type')).toHaveTextContent(/^Announcement bar$/);
    expect(within(row).getByTestId('cell-starts_at')).toHaveTextContent('1 Dec 2026 · 11:30');
    expect(within(other).getByTestId('cell-component_type')).toHaveTextContent('—');
    expect(within(other).getByTestId('cell-ends_at')).toHaveTextContent('Until it is paused');
    expect(within(other).queryByText('Unpublished changes')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'rowclick-1' }));
    expect(whereabouts()).toBe('/campaigns/website/c2');
  });

  it('lets a campaign be paused from its row, and is read again', async () => {
    const asked: Asked = [];
    const reads: Asked = [];
    const row = makeCampaign({ status: 'ACTIVE', live_version: 3, has_unpublished_changes: false, has_history: true });
    open('campaigns', [campaignRows([row], reads), answer(C.PAUSE_WEBSITE_CAMPAIGN, { record: { ...row, status: 'PAUSED' } }, asked)], '?selectedtab=all');
    fireEvent.click(await screen.findByRole('button', { name: 'Options for Diwali offer' }));
    expect((await screen.findAllByRole('menuitem')).map((item) => item.textContent)).toEqual(['Edit', 'Pause', 'Duplicate', 'Archive']);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Pause' }));
    const before = reads.length;
    fireEvent.click((await dialog()).getByRole('button', { name: 'Pause' }));
    await waitFor(() => expect(asked).toEqual([{ id: 'c1', expected_version: 3 }]));
    await waitFor(() => expect(reads.length).toBeGreaterThan(before));
  });

  it('opens the schedule of one from its row', async () => {
    open('campaigns', [campaignRows([makeCampaign()])], '?selectedtab=all');
    fireEvent.click(await screen.findByRole('button', { name: 'Options for Diwali offer' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Schedule' }));
    expect((await dialog()).getByText('Schedule Diwali offer')).toBeInTheDocument();
  });

  it('says when there is none', async () => {
    open('campaigns', [campaignRows([])], '?selectedtab=all');
    expect(await screen.findByText('No website campaign yet.')).toBeInTheDocument();
  });
});

describe('the list of occasions', () => {
  it('says what each is, the window it shows in, and whether it comes back', async () => {
    const asked: Asked = [];
    open('occasions', [typesMock(), occasionRows([makeOccasion({ components: [makeOccasionComponent({ type: 'CONFETTI', placement: 'OVERLAY' })] }), makeOccasion({ id: 'o2', name: 'Undated', occasion_type: 'NEW_KIND', current_window: null, recurrence: 'NONE' })], asked)], '?selectedtab=all');
    await waitFor(() => expect(within(screen.getAllByTestId('table-row')[0]).getByTestId('cell-occasion_type')).toHaveTextContent('Diwali'));
    const [row, other] = screen.getAllByTestId('table-row');
    expect(within(row).getByTestId('cell-component_type')).toHaveTextContent('Confetti');
    expect(within(row).getByTestId('cell-current_window')).toHaveTextContent('29 Oct 2027 · 00:00 to 31 Oct 2027 · 00:00');
    expect(within(row).getByTestId('cell-recurrence')).toHaveTextContent('Dates of each year');
    // A kind this console has no name for yet.
    expect(within(other).getByTestId('cell-occasion_type')).toHaveTextContent('NEW_KIND');
    expect(within(other).getByTestId('cell-current_window')).toHaveTextContent('—');
    expect(asked[0]).toMatchObject({ query: { sort_by: 'updated_at' } });
    fireEvent.click(screen.getByRole('button', { name: 'rowclick-0' }));
    expect(whereabouts()).toBe('/occasions/website/o1');
  });
});

describe('the calendar', () => {
  const phone = vi.spyOn(globalThis, 'matchMedia');
  const narrow = (is: boolean) => phone.mockImplementation((query) => ({ matches: is && query.includes('max-width'), media: query, onchange: null, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false }) as unknown as MediaQueryList);
  const entries = (list: ReturnType<typeof makeEntry>[], asked: Asked = []) => answer(C.WEBSITE_CAMPAIGN_CALENDAR, { entries: list }, asked);

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-10T06:00:00.000Z') });
    narrow(false);
  });
  afterEach(() => {
    vi.useRealTimers();
    narrow(false);
  });

  it('shows every day a campaign runs, up to the one before its end at midnight', async () => {
    const asked: Asked = [];
    open('campaigns', [entries([makeEntry(), makeEntry({ id: 'c2', name: 'Always on', starts_at: '2026-12-03T20:00:00.000Z', ends_at: null, status: 'SCHEDULED' })], asked)], '?selectedtab=calendar');
    const day = (date: string) => within(screen.getByTestId(`calendar-2026-12-${date}`));
    await waitFor(() => expect(day('02').getByRole('link', { name: 'Diwali offer, Active, on Duncit Main Website' })).toHaveAttribute('href', '/campaigns/website/c1'));
    expect(day('04').getByText('Diwali offer')).toBeInTheDocument();
    // It ends at 00:00 on the 5th in India.
    expect(day('05').queryByText('Diwali offer')).not.toBeInTheDocument();
    // 20:00 UTC is already the 4th there.
    expect(day('03').queryByText('Always on')).not.toBeInTheDocument();
    expect(day('04').getByText('Always on')).toBeInTheDocument();
    expect(day('31').getByText('Always on')).toBeInTheDocument();
    expect(screen.getByTestId('calendar-2026-12-10')).toHaveAttribute('aria-current', 'date');
    expect(screen.getByRole('table', { name: 'December 2026' })).toBeInTheDocument();
    const [first] = asked as { from: string; to: string }[];
    expect(first.from <= '2026-12-01' && first.to >= '2026-12-31').toBe(true);
  });

  it('goes from month to month, and back to this one', async () => {
    const asked: Asked = [];
    open('campaigns', [entries([], asked)], '?selectedtab=calendar');
    expect(await screen.findByText('Nothing shows in this month.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Next month' }));
    expect(screen.getByRole('heading', { name: 'January 2027' })).toBeInTheDocument();
    await waitFor(() => expect((asked.at(-1) as { to: string }).to >= '2027-01-31').toBe(true));
    fireEvent.click(screen.getByRole('button', { name: 'Previous month' }));
    fireEvent.click(screen.getByRole('button', { name: 'Previous month' }));
    expect(screen.getByRole('heading', { name: 'November 2026' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Today' }));
    expect(screen.getByRole('heading', { name: 'December 2026' })).toBeInTheDocument();
    await settled();
  });

  it('folds a full day, and opens it', async () => {
    const many = ['a', 'b', 'c', 'd', 'e'].map((id) => makeEntry({ id, name: `Campaign ${id}`, starts_at: '2026-12-15T06:00:00.000Z', ends_at: '2026-12-15T07:00:00.000Z' }));
    open('campaigns', [entries(many)], '?selectedtab=calendar');
    const day = within(await screen.findByTestId('calendar-2026-12-15'));
    await waitFor(() => expect(day.getAllByRole('link')).toHaveLength(3));
    expect(day.getAllByRole('link').map((link) => link.textContent)).toEqual(['Campaign a', 'Campaign b', 'Campaign c']);
    fireEvent.click(day.getByRole('button'));
    expect(day.getAllByRole('link')).toHaveLength(5);
    expect(day.queryByRole('button')).not.toBeInTheDocument();
  });

  it('lists only the days that have something on a phone', async () => {
    narrow(true);
    open('campaigns', [entries([makeEntry()])], '?selectedtab=calendar');
    const days = await screen.findAllByRole('region', { name: /December/ });
    expect(days.map((day) => day.getAttribute('aria-label'))).toEqual(['Wednesday 2 December', 'Thursday 3 December', 'Friday 4 December']);
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it('says when it could not be read', async () => {
    open('campaigns', [refuse(C.WEBSITE_CAMPAIGN_CALENDAR, 'No calendar')], '?selectedtab=calendar');
    expect(await screen.findByText('No calendar')).toBeInTheDocument();
  });

  it('shows an occasion once for each time it comes back', async () => {
    const twice = [makeEntry({ id: 'o1', name: 'Diwali lights', starts_at: '2026-12-02T04:30:00.000Z', ends_at: '2026-12-02T18:30:00.000Z' }), makeEntry({ id: 'o1', name: 'Diwali lights', starts_at: '2026-12-20T04:30:00.000Z', ends_at: '2026-12-20T18:30:00.000Z' })];
    open('occasions', [answer(O.WEBSITE_OCCASION_CALENDAR, { entries: twice })], '?selectedtab=calendar');
    await waitFor(() => expect(screen.getAllByRole('link', { name: 'Diwali lights, Active, on Duncit Main Website' })).toHaveLength(2));
    expect(screen.getAllByRole('link', { name: /Diwali lights/ })[0]).toHaveAttribute('href', '/occasions/website/o1');
  });
});

describe('the placements', () => {
  const items = [
    { kind: 'CAMPAIGN', entity_id: 'c1', component_id: 'comp-bar-1', type: 'ANNOUNCEMENT_BAR', placement: 'TOP_BAR', group: 'TOP_BAR' },
    { kind: 'OCCASION', entity_id: 'o1', component_id: 'comp-strip-1', type: 'GREETING_STRIP', placement: 'TOP_BAR', group: 'TOP_BAR' },
    { kind: 'CAMPAIGN', entity_id: 'c2', component_id: 'comp-new', type: 'SOMETHING_NEW', placement: 'FOOTER', group: null },
  ];
  const places = async () => within(await screen.findByRole('region', { name: 'Placements' }));
  const place = async (name: string) => {
    const rows = await (await places()).findAllByTestId('table-row');
    const found = rows.find((row) => within(row).getByTestId('cell-placement').textContent?.includes(name));
    if (!found) throw new Error(`No place ${name}`);
    return within(found);
  };

  it('say what is in each place of a page now, the winner first, and when a visitor last saw it', async () => {
    const asked: Asked = [];
    open('campaigns', [activeMock(items, asked), healthMock(), conflictsMock()], '?selectedtab=placements');
    await waitFor(async () => expect((await place('Above the header')).getAllByRole('link')).toHaveLength(2));
    const bar = await place('Above the header');
    expect(bar.getAllByRole('link').map((link) => [link.textContent, link.getAttribute('href')])).toEqual([
      ['Announcement bar', '/campaigns/website/c1'],
      ['Greeting strip', '/occasions/website/o1'],
    ]);
    expect(bar.getByText('The first one shows.')).toBeInTheDocument();
    expect(bar.getByTestId('cell-lastSeenAt')).toHaveTextContent('20 Nov 2026 · 11:30');
    expect(bar.getByTestId('cell-components')).toHaveTextContent('Announcement bar');
    const footer = await place('Footer');
    expect(footer.getByRole('link', { name: 'SOMETHING_NEW' })).toBeInTheDocument();
    expect(footer.getByTestId('cell-lastSeenAt')).toHaveTextContent('Not in 7 days');
    expect((await place('Header')).queryByRole('link', { name: /Hero/ })).not.toBeInTheDocument();
    expect(asked[0]).toEqual({ site: 'MAIN', path: '/' });
  });

  it('are of the website and the page that are picked', async () => {
    const asked: Asked = [];
    open('campaigns', [activeMock([], asked), healthMock(), conflictsMock()], '?selectedtab=placements');
    await places();
    await pickOption('Page', 'About');
    await waitFor(() => expect(asked).toContainEqual({ site: 'MAIN', path: '/about' }));
    await pickOption('Website', 'Duncit Ads');
    // That website has no such page, so its first one is read.
    await waitFor(() => expect(asked).toContainEqual({ site: 'ADS', path: '/' }));
    expect(screen.getByRole('combobox', { name: 'Page' })).toHaveTextContent('Home');
  });

  it('say what meets, with the drafts when they are asked for', async () => {
    const asked: Asked = [];
    const conflicts = answer(EXPERIENCE_CONFLICTS, ({ include_drafts }) => ({ websiteExperienceConflicts: include_drafts ? [makeConflict()] : [] }), asked);
    open('campaigns', [activeMock(), healthMock(), conflicts], '?selectedtab=placements');
    expect(await screen.findByText('Nothing meets on this website.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('switch', { name: 'With drafts' }));
    expect(await screen.findByText('Both want the bar above the header at the same time.')).toBeInTheDocument();
    expect(asked).toEqual([
      { site: 'MAIN', include_drafts: false },
      { site: 'MAIN', include_drafts: true },
    ]);
  });

  it('say what could not be read, part by part', async () => {
    const { unmount } = open('campaigns', [refuse(EXPERIENCE_ACTIVE, 'No configuration'), healthMock(), refuse(EXPERIENCE_CONFLICTS, 'No conflicts read')], '?selectedtab=placements');
    expect(await screen.findByText('No configuration')).toBeInTheDocument();
    expect(await screen.findByText('No conflicts read')).toBeInTheDocument();
    unmount();
    renderCampaigns(<WebsiteCampaignsPage />, { mocks: [permissionsMock(), refuse(EXPERIENCE_SITES, 'No websites'), activeMock(), healthMock(), conflictsMock()], entry: '/campaigns/website?selectedtab=placements' });
    expect(await screen.findByText('No websites')).toBeInTheDocument();
  });
});

describe('the templates', () => {
  const campaignTemplates = (asked: Asked = []) =>
    answer(
      C.WEBSITE_CAMPAIGN_TEMPLATES,
      ({ site }) => ({
        websiteCampaignTemplates:
          site === 'ADS' ? [] : [{ __typename: 'WebsiteCampaignTemplate', key: 'offer-bar', name: 'Offer bar', description: 'A bar with one button', objective: 'OFFER', sites: ['MAIN'], components: [makeCampaignComponent({ id: 'tpl' })] }],
      }),
      asked,
    );

  it('are a start for a campaign, all of them or those of one website', async () => {
    const asked: Asked = [];
    open('campaigns', [campaignTemplates(asked)], '?selectedtab=templates');
    const card = within(await screen.findByRole('region', { name: 'Offer bar' }));
    for (const text of ['Offer · Duncit Main Website', 'A bar with one button', 'Announcement bar']) expect(card.getByText(text)).toBeInTheDocument();
    expect(card.getByRole('link', { name: 'Use the template Offer bar' })).toHaveAttribute('href', '/campaigns/website/new?template=offer-bar');
    await pickOption('Website', 'Duncit Ads');
    expect(await screen.findByText('No template fits.')).toBeInTheDocument();
    expect(asked).toEqual([{ site: null }, { site: 'ADS' }]);
  });

  it('are only looked at by somebody who may not create', async () => {
    open('campaigns', [campaignTemplates()], '?selectedtab=templates', ['CAMPAIGN_VIEW']);
    expect(await screen.findByRole('region', { name: 'Offer bar' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Use the template/ })).not.toBeInTheDocument();
  });

  it('are a start for an occasion too', async () => {
    const template = (key: string, occasion_type: string) => ({ __typename: 'WebsiteOccasionTemplate', key, name: `Template ${key}`, description: 'Lights', occasion_type, components: [makeOccasionComponent({ id: key })] });
    open('occasions', [typesMock(), answer(O.WEBSITE_OCCASION_TEMPLATES, { websiteOccasionTemplates: [template('one', 'DIWALI'), template('two', 'NEW_KIND')] })], '?selectedtab=templates');
    const card = within(await screen.findByRole('region', { name: 'Template one' }));
    expect(await card.findByText('Diwali')).toBeInTheDocument();
    expect(card.getByRole('link')).toHaveAttribute('href', '/occasions/website/new?template=one');
    expect(within(screen.getByRole('region', { name: 'Template two' })).getByText('NEW_KIND')).toBeInTheDocument();
  });

  it('say when they could not be read', async () => {
    const { unmount } = open('campaigns', [refuse(C.WEBSITE_CAMPAIGN_TEMPLATES, 'No templates')], '?selectedtab=templates');
    expect(await screen.findByText('No templates')).toBeInTheDocument();
    unmount();
    open('occasions', [typesMock(), refuse(O.WEBSITE_OCCASION_TEMPLATES, 'No templates')], '?selectedtab=templates');
    expect(await screen.findByText('No templates')).toBeInTheDocument();
  });
});

describe('the activity log', () => {
  it('is of every campaign, each named', async () => {
    const asked: Asked = [];
    open('campaigns', [answer(C.WEBSITE_CAMPAIGN_LOGS_TABLE, { websiteCampaignLogsTable: { __typename: 'WebsiteExperienceLogPage', total: 1, page: 1, page_size: 25, rows: [makeLog({ action: 'PUBLISHED', status: 'ACTIVE' })] } }, asked)], '?selectedtab=logs');
    const row = within(await screen.findByTestId('table-row'));
    expect(row.getByTestId('cell-entity_name')).toHaveTextContent('Diwali offer');
    expect(row.getByTestId('cell-action')).toHaveTextContent('Published');
    expect(row.getByTestId('cell-status')).toHaveTextContent('Active');
    expect(row.getByTestId('cell-sites')).toHaveTextContent('Duncit Main Website');
    expect(asked[0]).toMatchObject({ query: { sort_by: 'created_at', sort_dir: 'desc' } });
  });

  it('is of every occasion', async () => {
    open('occasions', [answer(O.WEBSITE_OCCASION_LOGS_TABLE, { websiteOccasionLogsTable: { __typename: 'WebsiteExperienceLogPage', total: 0, page: 1, page_size: 25, rows: [] } })], '?selectedtab=logs');
    expect(await screen.findByText('Nothing has happened yet.')).toBeInTheDocument();
  });
});
