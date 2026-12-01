import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MockedResponse } from '@apollo/client/testing';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { WebsiteCampaign, WebsiteExperiencePermission, WebsiteOccasion } from '@duncit/gql-types';
import { renderCampaigns, settled, whereabouts } from '../campaign-testkit';
import {
  ALL_PERMISSIONS,
  answer,
  apiValues,
  combineMock,
  EDITOR_PERMISSIONS,
  makeCampaign,
  makeCampaignComponent,
  makeConflict,
  makeLead,
  makeLog,
  makeOccasion,
  makeVersion,
  permissionsMock,
  previewMock,
  refuse,
  sitesMock,
} from '../mocks/website-experience.mock';

vi.mock('@duncit/table', async () => (await import('../mocks/competitors.mock')).competitorTable());
const toasts = vi.hoisted(() => ({ notifyError: vi.fn(), notifySuccess: vi.fn() }));
vi.mock('@duncit/dialogs', async (importOriginal) => ({ ...(await importOriginal<typeof import('@duncit/dialogs')>()), ...toasts }));
vi.mock('../../src/components/DateTimeField', async () => ({ default: (await import('../mocks/website-fields.mock')).MomentBox }));

import { actionsFor } from '../../src/pages/website-experience/lifecycle/actions';
import { versionNote } from '../../src/pages/website-experience/versions/VersionsTab';
import { EXPERIENCE_PERMISSIONS } from '../../src/pages/website-experience/queries';
import WebsiteCampaignDetailPage from '../../src/pages/website-campaigns/detail';
import { CAMPAIGN_SYSTEM } from '../../src/pages/website-campaigns/system';
import * as C from '../../src/pages/website-campaigns/queries';
import WebsiteOccasionDetailPage from '../../src/pages/website-occasions/detail';
import * as O from '../../src/pages/website-occasions/queries';

/** One record's page: what can be done to it, what stops that, its versions, its leads and its log. */

type Asked = Record<string, unknown>[];
const campaign = (over: Partial<WebsiteCampaign> = {}, uses?: number) => answer(C.WEBSITE_CAMPAIGN, { record: makeCampaign(over) }, [], uses);
const occasion = (over: Partial<WebsiteOccasion> = {}) => answer(O.WEBSITE_OCCASION, { record: makeOccasion(over) });
const typesMock = () => answer(O.WEBSITE_OCCASION_TYPES, { websiteOccasionTypes: [{ __typename: 'WebsiteOccasionType', key: 'DIWALI', name: 'Diwali', movable: true }] });

/** An address, on one of its tabs. */
const at = (path: string, tab: string) => (tab ? `${path}?selectedtab=${tab}` : path);

const openCampaign = (mocks: MockedResponse[], tab = '', held: readonly WebsiteExperiencePermission[] = ALL_PERMISSIONS) =>
  renderCampaigns(<WebsiteCampaignDetailPage />, { mocks: [...mocks, permissionsMock(held), sitesMock()], entry: at('/campaigns/website/c1', tab), path: '/campaigns/website/:id' });
const openOccasion = (mocks: MockedResponse[], tab = '') =>
  renderCampaigns(<WebsiteOccasionDetailPage />, { mocks: [...mocks, typesMock(), permissionsMock(), sitesMock()], entry: at('/occasions/website/o1', tab), path: '/occasions/website/:id' });

const actions = async (name = 'Diwali offer') => within(await screen.findByRole('group', { name: `Options for ${name}` }));
const buttons = async (name?: string) => (await actions(name)).getAllByRole('button').map((button) => button.textContent);
const press = async (action: string, name?: string) => fireEvent.click((await actions(name)).getByRole('button', { name: action }));
const dialog = async () => within(await screen.findByRole('dialog'));
const sayYes = async (label: string) => {
  fireEvent.click((await dialog()).getByRole('button', { name: label }));
  await settled();
};
const live = { status: 'ACTIVE', live_version: 3, has_unpublished_changes: false, has_history: true, published_at: '2026-11-20T06:00:00.000Z' } as const;

beforeEach(() => vi.clearAllMocks());
// What an action started, such as the record being read again, is let finish.
afterEach(settled);

describe('what can be done', () => {
  const can = () => true;
  const offered = (over: Partial<WebsiteCampaign>) => actionsFor(makeCampaign(over), CAMPAIGN_SYSTEM.permissions, can);

  it.each([
    [{}, ['EDIT', 'PUBLISH', 'SCHEDULE', 'DUPLICATE', 'DELETE']],
    [{ has_history: true }, ['EDIT', 'PUBLISH', 'SCHEDULE', 'DUPLICATE', 'ARCHIVE']],
    [{ ...live }, ['EDIT', 'PAUSE', 'DUPLICATE', 'ARCHIVE']],
    [{ ...live, has_unpublished_changes: true }, ['EDIT', 'PUBLISH', 'PAUSE', 'DUPLICATE', 'ARCHIVE']],
    [{ ...live, status: 'SCHEDULED' as const }, ['EDIT', 'SCHEDULE', 'PAUSE', 'DUPLICATE', 'ARCHIVE']],
    [{ ...live, status: 'PAUSED' as const }, ['EDIT', 'RESUME', 'DUPLICATE', 'ARCHIVE']],
    [{ ...live, status: 'EXPIRED' as const }, ['EDIT', 'SCHEDULE', 'DUPLICATE', 'ARCHIVE']],
    [{ ...live, status: 'ARCHIVED' as const }, ['DUPLICATE']],
  ])('with a campaign that is %o', (over, expected) => expect(offered(over)).toEqual(expected));

  it('with an occasion is also to switch it on or off, and to schedule it only when it shows once', () => {
    const of = (over: Partial<WebsiteOccasion>) => actionsFor(makeOccasion(over), CAMPAIGN_SYSTEM.permissions, can);
    expect(of({})).toEqual(['EDIT', 'PUBLISH', 'DISABLE', 'DUPLICATE', 'DELETE']);
    expect(of({ recurrence: 'NONE' })).toContain('SCHEDULE');
    // Switched off reads as paused, and is switched on again rather than resumed.
    const off = of({ enabled: false, status: 'PAUSED', live_version: 2, has_unpublished_changes: false, has_history: true });
    expect(off).toEqual(['EDIT', 'ENABLE', 'DUPLICATE', 'ARCHIVE']);
    expect(of({ enabled: false, status: 'ARCHIVED', has_history: true })).toEqual(['DUPLICATE']);
  });

  it('is only what the person may do', async () => {
    openCampaign([campaign()], '', EDITOR_PERMISSIONS);
    expect(await buttons()).toEqual(['Edit', 'Duplicate', 'Delete']);
  });

  it('is nothing for somebody who only reads, and the page still opens', async () => {
    openCampaign([campaign()], '', ['CAMPAIGN_VIEW']);
    expect(await screen.findByRole('heading', { name: 'Diwali offer' })).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'Options for Diwali offer' })).not.toBeInTheDocument();
    // Leads and figures are another permission.
    expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual(['Overview', 'Preview', 'Versions', 'Activity Logs']);
  });
});

describe('each action', () => {
  it.each([
    ['Pause', C.PAUSE_WEBSITE_CAMPAIGN, { ...live }, 'Pause Diwali offer?', 'Diwali offer is paused.'],
    ['Resume', C.RESUME_WEBSITE_CAMPAIGN, { ...live, status: 'PAUSED' as const }, 'Resume Diwali offer?', 'Diwali offer runs again.'],
    ['Archive', C.ARCHIVE_WEBSITE_CAMPAIGN, { ...live }, 'Archive Diwali offer?', 'Diwali offer is archived.'],
  ])('%s asks, sends the version that was looked at, and says it is done', async (action, document, over, title, done) => {
    const asked: Asked = [];
    openCampaign([answer(document, { record: makeCampaign({ ...over }) }, asked), campaign(over)]);
    await press(action);
    expect((await dialog()).getByText(title)).toBeInTheDocument();
    expect((await dialog()).getByTestId('confirm-dialog-message')).toHaveTextContent('Duncit Main Website');
    await sayYes(action);
    await waitFor(() => expect(toasts.notifySuccess).toHaveBeenCalledWith(done));
    expect(asked).toEqual([{ id: 'c1', expected_version: 3 }]);
  });

  it('is not done on a no', async () => {
    const asked: Asked = [];
    openCampaign([answer(C.PAUSE_WEBSITE_CAMPAIGN, { record: makeCampaign(live) }, asked), campaign(live)]);
    await press('Pause');
    await sayYes('Cancel');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(asked).toEqual([]);
    expect(toasts.notifySuccess).not.toHaveBeenCalled();
  });

  it('shows the campaign as it is afterwards', async () => {
    const after = answer(C.WEBSITE_CAMPAIGN, { record: makeCampaign({ ...live, status: 'PAUSED' }) });
    openCampaign([answer(C.PAUSE_WEBSITE_CAMPAIGN, { record: makeCampaign({ ...live, status: 'PAUSED' }) }), campaign(live, 1), after]);
    await press('Pause');
    await sayYes('Pause');
    expect(await screen.findByText('Paused')).toBeInTheDocument();
    expect(await buttons()).toContain('Resume');
  });

  it('opens the editor, and the copy it made', async () => {
    openCampaign([campaign()]);
    await press('Edit');
    expect(whereabouts()).toBe('/campaigns/website/c1/edit');
  });

  it('duplicates into a draft of its own', async () => {
    const asked: Asked = [];
    openCampaign([answer(C.DUPLICATE_WEBSITE_CAMPAIGN, { record: makeCampaign({ id: 'c2', name: 'Diwali offer (copy)' }) }, asked), campaign()]);
    await press('Duplicate');
    await sayYes('Duplicate');
    await waitFor(() => expect(whereabouts()).toBe('/campaigns/website/c2'));
    expect(asked).toEqual([{ id: 'c1' }]);
  });

  it('deletes a draft nobody saw, and goes back to the list', async () => {
    const asked: Asked = [];
    openCampaign([answer(C.DELETE_WEBSITE_CAMPAIGN_DRAFT, { deleteWebsiteCampaignDraft: true }, asked), campaign()]);
    await press('Delete');
    expect((await dialog()).getByText('This draft is deleted for good.')).toBeInTheDocument();
    await sayYes('Delete');
    await waitFor(() => expect(whereabouts()).toBe('/campaigns/website'));
    expect(asked).toEqual([{ id: 'c1' }]);
  });

  it('switches an occasion off and on', async () => {
    const asked: Asked = [];
    const on = { status: 'ACTIVE' as const, live_version: 2, has_unpublished_changes: false, has_history: true };
    const { unmount } = openOccasion([answer(O.SET_WEBSITE_OCCASION_ENABLED, { record: makeOccasion({ ...on, enabled: false }) }, asked), occasion(on)]);
    await press('Switch off', 'Diwali lights');
    await sayYes('Switch off');
    await waitFor(() => expect(asked).toEqual([{ id: 'o1', expected_version: 2, enabled: false }]));
    unmount();
    openOccasion([answer(O.SET_WEBSITE_OCCASION_ENABLED, { record: makeOccasion(on) }, asked), occasion({ ...on, status: 'PAUSED', enabled: false })]);
    expect(await screen.findByText(/Switched off: it keeps its dates/)).toBeInTheDocument();
    await press('Switch on', 'Diwali lights');
    await sayYes('Switch on');
    await waitFor(() => expect(asked[1]).toEqual({ id: 'o1', expected_version: 2, enabled: true }));
  });
});

describe('publishing', () => {
  it('goes ahead when it meets nothing', async () => {
    const asked: Asked = [];
    openCampaign([answer(C.PUBLISH_WEBSITE_CAMPAIGN, { record: makeCampaign(live) }, asked), campaign()]);
    await press('Publish');
    await sayYes('Publish');
    await waitFor(() => expect(asked).toEqual([{ id: 'c1', expected_version: 3, accept_conflicts: false }]));
    expect(toasts.notifySuccess).toHaveBeenCalledWith('Diwali offer is published.');
  });

  it('lists what it meets, and sends it accepted on a yes', async () => {
    const asked: Asked = [];
    openCampaign([refuse(C.PUBLISH_WEBSITE_CAMPAIGN, 'x', { code: 'CONFLICTS', conflicts: [makeConflict()] }), answer(C.PUBLISH_WEBSITE_CAMPAIGN, { record: makeCampaign(live) }, asked), campaign()]);
    await press('Publish');
    await sayYes('Publish');
    expect(await screen.findByText('It meets something else')).toBeInTheDocument();
    await sayYes('Publish anyway');
    await waitFor(() => expect(asked).toEqual([{ id: 'c1', expected_version: 3, accept_conflicts: true }]));
  });

  it('opens the editor when the two cannot run together', async () => {
    openCampaign([refuse(C.PUBLISH_WEBSITE_CAMPAIGN, 'x', { code: 'CONFLICTS', conflicts: [makeConflict({ severity: 'BLOCKING' })] }), campaign()]);
    await press('Publish');
    await sayYes('Publish');
    await screen.findByText('It cannot run together with something else');
    await sayYes('Change it');
    await waitFor(() => expect(whereabouts()).toBe('/campaigns/website/c1/edit'));
    expect(toasts.notifySuccess).not.toHaveBeenCalled();
  });

  it('lists what has to be fixed first, with the way to the editor', async () => {
    const issues = [{ path: 'components[0].values.heading', message: 'This is needed.' }];
    openCampaign([refuse(C.PUBLISH_WEBSITE_CAMPAIGN, 'components[0].values.heading: This is needed.', { code: 'BAD_USER_INPUT', issues }), campaign()]);
    await press('Publish');
    await sayYes('Publish');
    const list = within(await screen.findByRole('list', { name: 'What to fix' }));
    expect(list.getByText('Content')).toBeInTheDocument();
    expect(list.getByText('This is needed.')).toBeInTheDocument();
    await sayYes('Open the editor');
    await waitFor(() => expect(whereabouts()).toBe('/campaigns/website/c1/edit'));
    expect(toasts.notifyError).not.toHaveBeenCalled();
  });

  it('stays here when nothing is fixed now', async () => {
    openCampaign([refuse(C.PUBLISH_WEBSITE_CAMPAIGN, 'x', { code: 'BAD_USER_INPUT', issues: [{ path: 'name', message: 'Short' }] }), campaign()]);
    await press('Publish');
    await sayYes('Publish');
    await screen.findByText('Some things need fixing first');
    await sayYes('Cancel');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(whereabouts()).toBe('/campaigns/website/c1');
  });

  it('says that somebody else changed it, and reads the newest', async () => {
    const newest = answer(C.WEBSITE_CAMPAIGN, { record: makeCampaign({ name: 'Theirs', version: 4 }) });
    openCampaign([refuse(C.PUBLISH_WEBSITE_CAMPAIGN, 'Changed', { code: 'VERSION_CONFLICT' }), campaign({}, 1), newest]);
    await press('Publish');
    await sayYes('Publish');
    await screen.findByText('Somebody else changed this');
    await sayYes('Load the newest');
    expect(await screen.findByRole('heading', { name: 'Theirs' })).toBeInTheDocument();
  });

  it('says when the newest could not be read, and goes on with what is there', async () => {
    openCampaign([refuse(C.PUBLISH_WEBSITE_CAMPAIGN, 'Changed', { code: 'VERSION_CONFLICT' }), campaign({}, 1), refuse(C.WEBSITE_CAMPAIGN, 'The database is away')]);
    await press('Publish');
    await sayYes('Publish');
    await screen.findByText('Somebody else changed this');
    await sayYes('Load the newest');
    await waitFor(() => expect(toasts.notifyError).toHaveBeenCalledWith('The database is away'));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.getByRole('heading', { name: 'Diwali offer' })).toBeInTheDocument();
    expect((await actions()).getByRole('button', { name: 'Publish' })).toBeEnabled();
  });

  it('does not take an empty answer for a change', async () => {
    openCampaign([answer(C.PAUSE_WEBSITE_CAMPAIGN, { record: null }), campaign(live)]);
    await press('Pause');
    await sayYes('Pause');
    await waitFor(() => expect(toasts.notifyError).toHaveBeenCalledWith('It could not be saved. Try again.'));
    expect(toasts.notifySuccess).not.toHaveBeenCalled();
  });

  it('says why it was refused', async () => {
    openCampaign([refuse(C.PUBLISH_WEBSITE_CAMPAIGN, 'This website campaign is archived.', { code: 'CONFLICT' }), campaign()]);
    await press('Publish');
    await sayYes('Publish');
    await waitFor(() => expect(toasts.notifyError).toHaveBeenCalledWith('This website campaign is archived.'));
  });

  it('is of the changes, when it is live already', async () => {
    openCampaign([campaign({ ...live, has_unpublished_changes: true, live_starts_at: '2026-11-20T06:00:00.000Z', live_ends_at: null })]);
    expect(await buttons()).toContain('Publish changes');
    expect(screen.getByText('There are saved changes visitors do not see yet. Publish to show them.')).toBeInTheDocument();
    expect(screen.getByText('Visitors still see the published dates: 20 Nov 2026 · 11:30 to Until it is paused.')).toBeInTheDocument();
  });
});

describe('scheduling', () => {
  const ahead = (days: number) => new Date(Math.round((Date.now() + days * 86_400_000) / 60_000) * 60_000);
  /** The wall clock in India that reads this moment, as the picker would give it. */
  const onWall = (moment: Date) => {
    const parts = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(moment).map(({ type, value }) => [type, value]));
    return new Date(Number(parts.year), Number(parts.month) - 1, Number(parts.day), Number(parts.hour), Number(parts.minute)).toISOString();
  };
  const fill = (label: string | RegExp, moment: Date) => fireEvent.change(screen.getByLabelText(label), { target: { value: onWall(moment) } });

  it('sets the dates and publishes, with no end for a campaign that runs on', async () => {
    const asked: Asked = [];
    const start = ahead(3);
    openCampaign([answer(C.SCHEDULE_WEBSITE_CAMPAIGN, { record: makeCampaign({ ...live, status: 'SCHEDULED' }) }, asked), campaign()]);
    await press('Schedule');
    const ask = await dialog();
    expect(ask.getByText('Schedule Diwali offer')).toBeInTheDocument();
    fireEvent.click(ask.getByRole('button', { name: 'Schedule' }));
    expect(await ask.findByText('This is needed.')).toBeInTheDocument();
    fill('Starts', start);
    fireEvent.click(ask.getByRole('button', { name: 'Schedule' }));
    await waitFor(() => expect(asked).toEqual([{ id: 'c1', expected_version: 3, starts_at: start.toISOString(), ends_at: null, accept_conflicts: false }]));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(toasts.notifySuccess).toHaveBeenCalledWith('Diwali offer is scheduled.');
  });

  it('needs an end for an occasion, and keeps the dates when it meets something', async () => {
    const asked: Asked = [];
    const [start, end] = [ahead(3), ahead(5)];
    openOccasion([
      refuse(O.SCHEDULE_WEBSITE_OCCASION, 'x', { code: 'CONFLICTS', conflicts: [makeConflict()] }),
      answer(O.SCHEDULE_WEBSITE_OCCASION, { record: makeOccasion({ status: 'SCHEDULED' }) }, asked),
      occasion({ recurrence: 'NONE', windows: [] }),
    ]);
    await press('Schedule', 'Diwali lights');
    const ask = await dialog();
    fill('Starts', start);
    fireEvent.click(ask.getByRole('button', { name: 'Schedule' }));
    expect(await ask.findByText('This is needed.')).toBeInTheDocument();
    fill('Ends', end);
    fireEvent.click(ask.getByRole('button', { name: 'Schedule' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Publish anyway' }));
    await waitFor(() => expect(asked).toEqual([{ id: 'o1', expected_version: 2, starts_at: start.toISOString(), ends_at: end.toISOString(), accept_conflicts: true }]));
  });

  it('can be left', async () => {
    openCampaign([campaign()]);
    await press('Schedule');
    fireEvent.click((await dialog()).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });
});

describe('what it is', () => {
  it('is said with what it puts on the websites', async () => {
    const bar = makeCampaignComponent({ pages: ['/about'], devices: ['MOBILE'], site_overrides: [{ __typename: 'WebsiteComponentOverride', site: 'ADS', values: apiValues({ heading: 'Ads' }) }] });
    const popup = makeCampaignComponent({ id: 'comp-pop-1', type: 'PROMO_POPUP', placement: 'POPUP', enabled: false });
    openCampaign([campaign({ sites: ['MAIN', 'ADS'], components: [bar, popup], starts_at: '2027-01-01T13:00:00.000Z' })]);
    const facts = within(await screen.findByTestId('campaign-facts'));
    for (const text of ['Duncit Main Website, Duncit Ads', 'Offer', 'A press on a button', '1 Jan 2027 · 18:30', 'Until it is paused', 'diwali-offer']) expect(facts.getByText(text)).toBeInTheDocument();
    expect(screen.getByText('Two for one')).toBeInTheDocument();
    const list = within(screen.getByRole('list', { name: 'Components' }));
    expect(list.getByText('Above the header · /about · Phone · differs on Duncit Ads')).toBeInTheDocument();
    expect(list.getByText('Off')).toBeInTheDocument();
    // Nothing is live, so no dates are.
    expect(screen.queryByText(/Visitors still see/)).not.toBeInTheDocument();
  });

  it('says what is not chosen yet', async () => {
    const { unmount } = openCampaign([campaign({ sites: [], utm_campaign: '', live_version: 2 })]);
    const facts = within(await screen.findByTestId('campaign-facts'));
    // The websites, the tracking name and when it was published.
    expect(facts.getAllByText('—')).toHaveLength(3);
    unmount();
    openOccasion([occasion({ sites: [], current_window: null, live_version: 1 })]);
    const dates = within(await screen.findByTestId('occasion-facts'));
    expect(dates.getAllByText('—').length).toBeGreaterThanOrEqual(2);
  });

  it('is said of an occasion with every year it shows in', async () => {
    openOccasion([occasion({ description: 'Lights', current_window: null, components: [], pages: ['/about'], exclude_pages: ['/blog/*'] })]);
    const facts = within(await screen.findByTestId('occasion-facts'));
    expect(await facts.findByText('Diwali')).toBeInTheDocument();
    for (const text of ['Dates of each year', '/about', '/blog/*']) expect(facts.getByText(text)).toBeInTheDocument();
    expect(screen.getByText('29 Oct 2027 · 00:00 to 31 Oct 2027 · 00:00')).toBeInTheDocument();
    expect(screen.getByText('No components yet')).toBeInTheDocument();
  });

  it('says when an occasion shows once, now or next', async () => {
    openOccasion([occasion({ recurrence: 'NONE', live_version: 2, has_unpublished_changes: false, published_at: '2026-11-20T06:00:00.000Z', occasion_type: 'OLD' })]);
    const facts = within(await screen.findByTestId('occasion-facts'));
    expect(facts.getByText('29 Oct 2027 · 00:00 to 31 Oct 2027 · 00:00')).toBeInTheDocument();
    expect(facts.getByText('OLD')).toBeInTheDocument();
    expect(facts.getByText('Every page')).toBeInTheDocument();
  });

  it('opens on the websites before anybody outside sees it', async () => {
    openCampaign([campaign(), previewMock(), combineMock()], 'preview');
    expect(await screen.findByTestId('preview-frame')).toBeInTheDocument();
  });

  it('does not exist, or could not be read', async () => {
    const { unmount } = openCampaign([answer(C.WEBSITE_CAMPAIGN, { record: null })]);
    expect(await screen.findByText('This website campaign does not exist.')).toBeInTheDocument();
    unmount();
    openOccasion([refuse(O.WEBSITE_OCCASION, 'There is no website occasion with this id.', { code: 'NOT_FOUND' })]);
    expect(await screen.findByText('There is no website occasion with this id.')).toBeInTheDocument();
  });

  it('is not for somebody without access', async () => {
    openCampaign([campaign()], '', ['OCCASION_VIEW']);
    expect(await screen.findByTestId('no-access')).toBeInTheDocument();
  });

  it('says when it is not known what the person may do', async () => {
    renderCampaigns(<WebsiteCampaignDetailPage />, { mocks: [refuse(EXPERIENCE_PERMISSIONS, 'Signed out'), campaign()], entry: '/campaigns/website/c1', path: '/campaigns/website/:id' });
    expect(await screen.findByText('Signed out')).toBeInTheDocument();
  });
});

describe('the test’s winner', () => {
  const variants = [
    { __typename: 'WebsiteCampaignVariant' as const, key: 'A', name: 'Control', weight: 60, overrides: [] },
    { __typename: 'WebsiteCampaignVariant' as const, key: 'B', name: 'Louder', weight: 40, overrides: [] },
  ];

  it('is picked by a person, for everybody', async () => {
    const asked: Asked = [];
    openCampaign([answer(C.SET_WEBSITE_CAMPAIGN_WINNER, { record: makeCampaign({ variants, winner_variant: 'B' }) }, asked), campaign({ variants })]);
    expect(await screen.findByText('The test is running.')).toBeInTheDocument();
    expect(screen.getByText('B: Louder')).toBeInTheDocument();
    expect(screen.getByText('40% of visitors')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Everybody gets Louder' }));
    expect((await dialog()).getByText('Give everybody variant B?')).toBeInTheDocument();
    await sayYes('Everybody gets this');
    await waitFor(() => expect(asked).toEqual([{ id: 'c1', expected_version: 3, variant: 'B' }]));
    expect(toasts.notifySuccess).toHaveBeenCalledWith('Diwali offer: the test is updated.');
  });

  it('can be taken back, and the test runs again', async () => {
    const asked: Asked = [];
    openCampaign([answer(C.SET_WEBSITE_CAMPAIGN_WINNER, { record: makeCampaign({ variants }) }, asked), campaign({ variants, winner_variant: 'B' })]);
    expect(await screen.findByText('Everybody gets variant B.')).toBeInTheDocument();
    expect(screen.getByText('Winner')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Run the test again' }));
    await sayYes('Run the test again');
    await waitFor(() => expect(asked).toEqual([{ id: 'c1', expected_version: 3, variant: null }]));
  });

  it('is not picked on a no, nor by an editor', async () => {
    const asked: Asked = [];
    const { unmount } = openCampaign([answer(C.SET_WEBSITE_CAMPAIGN_WINNER, { record: makeCampaign({ variants }) }, asked), campaign({ variants })]);
    fireEvent.click(await screen.findByRole('button', { name: 'Everybody gets Control' }));
    await sayYes('Cancel');
    unmount();
    openCampaign([campaign({ variants, winner_variant: 'A' })], '', EDITOR_PERMISSIONS);
    expect(await screen.findByText('Winner')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Everybody gets/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Run the test again' })).not.toBeInTheDocument();
    expect(asked).toEqual([]);
  });
});

describe('its versions', () => {
  const versions = (...list: ReturnType<typeof makeVersion>[]) => answer(C.WEBSITE_CAMPAIGN_VERSIONS, { versions: list });
  const kept = [makeVersion(), makeVersion({ version: 2, published: true, note: 'PUBLISHED' }), makeVersion({ version: 1, note: 'ROLLED_BACK_TO_0', published: false })];
  const rows = async () => {
    await screen.findByRole('region', { name: 'Versions' });
    return screen.findAllByTestId('table-row');
  };
  const back = async (version: number) => {
    await rows();
    fireEvent.click(screen.getByRole('button', { name: `Options for version ${version}` }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Go back to this version' }));
  };

  it('are listed with who saved them and what they are to visitors', async () => {
    openCampaign([versions(...kept, makeVersion({ version: 0 })), campaign({ ...live, version: 3, live_version: 2 })], 'versions');
    const list = await rows();
    expect(within(list[0]).getAllByText('Working copy').length).toBeGreaterThan(0);
    expect(within(list[1]).getAllByText('Live version').length).toBeGreaterThan(0);
    expect(within(list[1]).getByText('Published')).toBeInTheDocument();
    expect(within(list[2]).getByText('Back to version 0')).toBeInTheDocument();
    expect(within(list[0]).getByText('20 Nov 2026 · 11:30')).toBeInTheDocument();
    // The version that is open has nowhere to go back to.
    expect(screen.queryByRole('button', { name: 'Options for version 3' })).not.toBeInTheDocument();
  });

  it('bring one back as the working copy, or straight onto the websites of a running campaign', async () => {
    const asked: Asked = [];
    openCampaign([answer(C.ROLLBACK_WEBSITE_CAMPAIGN, { record: makeCampaign({ ...live, version: 4 }) }, asked), versions(...kept), campaign({ ...live, live_version: 3 })], 'versions');
    await back(2);
    expect((await dialog()).getByText('It becomes the working copy and goes live at once.')).toBeInTheDocument();
    await sayYes('Go back to this version');
    await waitFor(() => expect(asked).toEqual([{ id: 'c1', expected_version: 3, to_version: 2 }]));
    expect(toasts.notifySuccess).toHaveBeenCalledWith('Diwali offer is back on the earlier version.');
  });

  it('say that visitors see nothing change while it is not live, and stay on a no', async () => {
    const asked: Asked = [];
    openCampaign([answer(C.ROLLBACK_WEBSITE_CAMPAIGN, { record: makeCampaign() }, asked), versions(...kept), campaign()], 'versions');
    await back(1);
    expect((await dialog()).getByText(/Visitors see nothing change until you publish/)).toBeInTheDocument();
    await sayYes('Cancel');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(asked).toEqual([]);
  });

  it('are only read by an editor, and say when they could not be', async () => {
    const { unmount } = openCampaign([versions(...kept), campaign()], 'versions', EDITOR_PERMISSIONS);
    await rows();
    expect(screen.queryByRole('button', { name: /Options for version/ })).not.toBeInTheDocument();
    unmount();
    openCampaign([refuse(C.WEBSITE_CAMPAIGN_VERSIONS, 'Timed out'), campaign()], 'versions');
    expect(await screen.findByText('Timed out')).toBeInTheDocument();
  });

  it('are an occasion’s too', async () => {
    const asked: Asked = [];
    openOccasion([answer(O.ROLLBACK_WEBSITE_OCCASION, { record: makeOccasion() }, asked), answer(O.WEBSITE_OCCASION_VERSIONS, { versions: [makeVersion({ version: 2 }), makeVersion({ version: 1, published: true })] }), occasion()], 'versions');
    expect((await rows())[1]).toHaveTextContent('Was live');
    await back(1);
    await sayYes('Go back to this version');
    await waitFor(() => expect(asked).toEqual([{ id: 'o1', expected_version: 2, to_version: 1 }]));
  });

  it('are named by why they were kept', () => {
    const t = ((key: string, options?: { vars?: { version?: string } }) => `${key.split('.').at(-1)}${options?.vars?.version ?? ''}`) as never;
    expect(versionNote(t, 'ROLLED_BACK_TO_4')).toBe('rolledBackTo4');
    expect(versionNote(t, 'SAVED')).toBe('saved');
    expect(versionNote(t, 'SOMETHING_NEW')).toBe('SOMETHING_NEW');
  });
});

describe('its leads', () => {
  it('are listed as the server sends them, and open with the way to the CRM', async () => {
    const asked: Asked = [];
    openCampaign([answer(C.WEBSITE_CAMPAIGN_LEADS_TABLE, { websiteCampaignLeadsTable: { __typename: 'WebsiteCampaignLeadPage', total: 1, page: 1, page_size: 25, rows: [makeLead()] } }, asked), campaign()], 'leads');
    const row = within(await screen.findByTestId('table-row'));
    expect(asked[0]).toMatchObject({ query: { sort_by: 'created_at', sort_dir: 'desc', filters: [{ field: 'campaign_id', op: 'eq', value: 'c1' }] } });
    expect(row.getByTestId('cell-email')).toHaveTextContent('r•••@•••.com');
    expect(row.getByTestId('cell-lead_type')).toHaveTextContent('Host lead');
    expect(row.getByTestId('cell-outcome')).toHaveTextContent('New lead');
    fireEvent.click(screen.getByRole('button', { name: 'rowclick-0' }));
    const drawer = within(await screen.findByRole('dialog', { name: 'Ravi Kumar' }));
    expect(drawer.getByText('duncit-website / website_campaign / diwali-offer')).toBeInTheDocument();
    expect(drawer.getByText('Phone', { selector: '.MuiTypography-body2' })).toBeInTheDocument();
    expect(drawer.getByRole('link', { name: 'Open the CRM lead' })).toHaveAttribute('href', 'https://crm.duncit.com/host-leads/crm1');
    // What was not sent is not listed.
    expect(drawer.queryByText('Message')).not.toBeInTheDocument();
    fireEvent.click(drawer.getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('say why one failed, and that there is none yet', async () => {
    const failed = makeLead({ outcome: 'FAILED', failure: 'The CRM has no such city.', crm_url: null, crm_lead_id: null, variant: null, email: '', phone: '' });
    const { unmount } = openCampaign([answer(C.WEBSITE_CAMPAIGN_LEADS_TABLE, { websiteCampaignLeadsTable: { __typename: 'WebsiteCampaignLeadPage', total: 1, page: 1, page_size: 25, rows: [failed] } }), campaign()], 'leads');
    await screen.findByTestId('table-row');
    fireEvent.click(screen.getByRole('button', { name: 'rowclick-0' }));
    const drawer = within(await screen.findByRole('dialog'));
    expect(drawer.getByText('The CRM has no such city.')).toBeInTheDocument();
    expect(drawer.queryByRole('link')).not.toBeInTheDocument();
    unmount();
    openCampaign([answer(C.WEBSITE_CAMPAIGN_LEADS_TABLE, { websiteCampaignLeadsTable: { __typename: 'WebsiteCampaignLeadPage', total: 0, page: 1, page_size: 25, rows: [] } }), campaign()], 'leads');
    expect(await screen.findByText('Nobody has sent a form yet.')).toBeInTheDocument();
  });
});

describe('its log', () => {
  const logs = (rows: ReturnType<typeof makeLog>[], asked: Asked = []) => answer(C.WEBSITE_CAMPAIGN_LOGS_TABLE, { websiteCampaignLogsTable: { __typename: 'WebsiteExperienceLogPage', total: rows.length, page: 1, page_size: 25, rows } }, asked);

  it('is of this record alone, and opens on what changed', async () => {
    const asked: Asked = [];
    openCampaign([logs([makeLog()], asked), campaign()], 'logs');
    const row = within(await screen.findByTestId('table-row'));
    expect(asked[0]).toMatchObject({ query: { filters: [{ field: 'entity_id', op: 'eq', value: 'c1' }] } });
    expect(row.queryByTestId('cell-entity_name')).not.toBeInTheDocument();
    expect(row.getByTestId('cell-action')).toHaveTextContent('Saved');
    fireEvent.click(screen.getByRole('button', { name: 'rowclick-0' }));
    const drawer = within(await screen.findByRole('dialog', { name: 'Saved' }));
    const change = within(drawer.getByTestId('change-name'));
    expect(change.getByText('Diwali')).toBeInTheDocument();
    expect(change.getByText('Diwali offer')).toBeInTheDocument();
    expect(drawer.getByText('Console')).toBeInTheDocument();
  });

  it('reads whatever a newer server wrote', async () => {
    openCampaign([logs([makeLog({ action: 'SOMETHING_NEW', source: 'MCP', actor_name: '', sites: [], status: null, version: null, before_json: 'broken', after_json: '{"sites":["MAIN"],"ends_at":null}' })]), campaign()], 'logs');
    const row = within(await screen.findByTestId('table-row'));
    expect(row.getByTestId('cell-action')).toHaveTextContent('SOMETHING_NEW');
    expect(row.getByTestId('cell-source')).toHaveTextContent('AI assistant');
    fireEvent.click(screen.getByRole('button', { name: 'rowclick-0' }));
    const drawer = within(await screen.findByRole('dialog', { name: 'SOMETHING_NEW' }));
    expect(within(drawer.getByTestId('change-sites')).getByText(/"MAIN"/)).toBeInTheDocument();
    expect(within(drawer.getByTestId('change-ends_at')).getAllByText('—')).toHaveLength(2);
  });

  it('says when no field changed', async () => {
    openCampaign([logs([makeLog({ before_json: '{}', after_json: '{}' })]), campaign()], 'logs');
    await screen.findByTestId('table-row');
    fireEvent.click(screen.getByRole('button', { name: 'rowclick-0' }));
    const drawer = within(await screen.findByRole('dialog'));
    expect(drawer.getByText('No field changed.')).toBeInTheDocument();
    fireEvent.click(drawer.getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('is an occasion’s too', async () => {
    openOccasion([answer(O.WEBSITE_OCCASION_LOGS_TABLE, { websiteOccasionLogsTable: { __typename: 'WebsiteExperienceLogPage', total: 1, page: 1, page_size: 25, rows: [makeLog({ kind: 'OCCASION', action: 'DISABLED' })] } }), occasion()], 'logs');
    expect(within(await screen.findByTestId('table-row')).getByTestId('cell-action')).toHaveTextContent('Switched off');
  });

  it('opens an occasion’s preview too', async () => {
    openOccasion([occasion(), previewMock(), combineMock()], 'preview');
    expect(await screen.findByTestId('preview-frame')).toBeInTheDocument();
  });
});
