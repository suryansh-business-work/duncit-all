import type { ComponentType } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { renderCampaigns, whereabouts } from '../campaign-testkit';
import {
  campaignActionMock,
  campaignHeadlineMock,
  deleteCampaignMock,
  launchCampaignMock,
  makeCampaign,
  makeCampaignDashboard,
  makeCampaignStats,
  makeFigures,
  makePostCampaign,
  type CampaignMockOptions,
} from '../mocks';
import { __setTableRows, tableById } from './table-mock';

const fetchMock = vi.hoisted(() => ({ calls: [] as unknown[][] }));
vi.mock('@duncit/table', async () => {
  const mock = await import('./table-mock');
  return {
    ...mock,
    useApolloTableFetch: (...args: unknown[]) => {
      fetchMock.calls.push(args);
      return mock.useApolloTableFetch();
    },
  };
});
const userCtx = vi.hoisted(() => ({ roles: ['MARKETING_MANAGER'] as string[] | undefined }));
vi.mock('@duncit/user-context', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/user-context')>()),
  useUserData: () => ({ user: userCtx.roles && { user_id: 'u1', roles: userCtx.roles } }),
}));
const toasts = vi.hoisted(() => ({ notifyError: vi.fn(), notifySuccess: vi.fn() }));
vi.mock('@duncit/dialogs', async (importOriginal) => ({ ...(await importOriginal<typeof import('@duncit/dialogs')>()), ...toasts }));
// Which channels have a wizard is the registry's to say, and grows: here only email has one, only popups have an Earlier tab, and only YouTube a notice.
vi.mock('../../src/pages/campaigns/registry', () => {
  const Earlier: ComponentType = () => <div>earlier popups</div>;
  const Notice: ComponentType<{ channel: string }> = ({ channel }) => <div>{`what to fix on ${channel}`}</div>;
  const screens: Record<string, object> = { POPUP: { Earlier }, YOUTUBE: { Notice } };
  const screensOf = (channel: string) => screens[channel] ?? {};
  return { screensOf, hasWizard: (channel: string) => channel === 'EMAIL' };
});

import AudienceCampaigns from '../../src/pages/campaigns/list/AudienceCampaigns';
import CampaignListPage from '../../src/pages/campaigns/list/CampaignListPage';
import ChannelCampaignsPage from '../../src/pages/campaigns/list/ChannelCampaignsPage';
import { CANCEL_CAMPAIGN, END_CAMPAIGN, PAUSE_CAMPAIGN, RESUME_CAMPAIGN, RETRY_CAMPAIGN, type CampaignAction } from '../../src/pages/campaigns/queries';

/** The variables the table is asked with, beside its own search and paging. */
const asked = () => (fetchMock.calls.at(-1)?.[3] as { extraVariables: Record<string, unknown> }).extraVariables;

const renderList = (mocks: MockedResponse[] = [campaignHeadlineMock()]) =>
  renderCampaigns(<ChannelCampaignsPage channel="EMAIL" />, { mocks, entry: '/campaigns/email' });

/** A row with one action, pressed and agreed to. */
const doAction = async (action: CampaignAction, label: string, mock: MockedResponse) => {
  __setTableRows([makeCampaign({ actions: [action] })]);
  renderList([campaignHeadlineMock(), mock]);
  fireEvent.click(await screen.findByRole('button', { name: label }));
  const dialog = await screen.findByRole('dialog');
  expect(dialog).toHaveTextContent('“Diwali offer”');
  fireEvent.click(within(dialog).getByRole('button', { name: label }));
};

beforeEach(() => {
  __setTableRows([]);
  fetchMock.calls.length = 0;
  userCtx.roles = ['MARKETING_MANAGER'];
  vi.clearAllMocks();
});

describe('a channel’s campaigns', () => {
  it('are asked for by channel, and say so while there are none', async () => {
    renderList();
    expect(screen.getByRole('heading', { name: 'Emails Campaign' })).toBeInTheDocument();
    expect(await screen.findByTestId('table-empty')).toHaveTextContent('Start one with New campaign');
    expect(asked()).toEqual({ channels: ['EMAIL'], list_id: null, deleted_only: false });
    expect(screen.getByPlaceholderText('Search by name, description or audience')).toBeInTheDocument();
  });

  it('show what each came to', async () => {
    __setTableRows([
      makeCampaign({ created_by: '' }),
      makeCampaign({ id: 'c2', name: 'Old one', description: '', audience: { kind: 'ALL_USERS', list_id: null, name: '', list_kind: null, list_mode: null }, stats: makeCampaignStats({ delivered: 0 }) }),
    ]);
    renderList();
    const [first, second] = await screen.findAllByTestId('table-row');
    const cell = (row: HTMLElement, field: string) => within(row).getByTestId(`cell-${field}`);
    expect(cell(first, 'name')).toHaveTextContent('Early booking for members');
    expect(cell(first, 'state')).toHaveTextContent('Sent');
    expect(cell(first, 'audience')).toHaveTextContent('In-App Audience');
    expect(cell(first, 'reachable')).toHaveTextContent('912');
    expect(cell(first, 'opened')).toHaveTextContent('50%');
    expect(cell(first, 'opened')).toHaveTextContent('440');
    expect(cell(first, 'clicked')).toHaveTextContent('10%');
    expect(cell(first, 'skipped')).toHaveTextContent('372');
    expect(cell(first, 'created_by')).toHaveTextContent('—');
    // Nothing was delivered, so a share of it says nothing.
    expect(cell(second, 'opened')).toHaveTextContent('—');
    expect(cell(second, 'audience')).toHaveTextContent('Every active Duncit account');
    expect(screen.queryByTestId('cell-channel')).not.toBeInTheDocument();
    expect(screen.queryByTestId('cell-cost')).not.toBeInTheDocument();
  });

  it('open on their own page', async () => {
    __setTableRows([makeCampaign()]);
    renderList();
    fireEvent.click(await screen.findByText('rowclick-0'));
    expect(whereabouts()).toBe('/campaigns/email/c1');
  });

  it('start in the wizard', () => {
    renderList();
    fireEvent.click(screen.getByRole('button', { name: 'New campaign' }));
    expect(whereabouts()).toBe('/campaigns/email/new');
  });

  it('cannot be started where there is no wizard yet, and say nothing of it', async () => {
    renderCampaigns(<ChannelCampaignsPage channel="WHATSAPP" />, { mocks: [campaignHeadlineMock()], entry: '/campaigns/whatsapp' });
    expect(await screen.findByTestId('table-empty')).toHaveTextContent('No campaigns yet.');
    expect(screen.queryByRole('button', { name: 'New campaign' })).not.toBeInTheDocument();
  });

  it('of posts are counted as posts are', async () => {
    __setTableRows([makePostCampaign()]);
    renderCampaigns(<ChannelCampaignsPage channel="INSTAGRAM" />, { mocks: [campaignHeadlineMock()], entry: '/campaigns/social/instagram' });
    const row = await screen.findByTestId('table-row');
    const cell = (field: string) => within(row).getByTestId(`cell-${field}`);
    expect(cell('audience')).toHaveTextContent('Duncit IndiaFollowers of the account');
    expect(cell('reachable')).toHaveTextContent('8,000');
    expect(cell('sent')).toHaveTextContent('3');
    expect(cell('opened')).toHaveTextContent(/^12,400$/);
    expect(cell('clicked')).toHaveTextContent('2.5%310');
    expect(cell('replied')).toHaveTextContent('25');
    expect(cell('failed')).toHaveTextContent('1');
    expect(cell('conversions')).toHaveTextContent('12');
    for (const field of ['delivered', 'unsubscribed', 'skipped']) expect(within(row).queryByTestId(`cell-${field}`)).not.toBeInTheDocument();
  });

  it('of a network are kept to those with deleted posts when the sidebar asks, until the filter is taken off', async () => {
    renderCampaigns(<ChannelCampaignsPage channel="INSTAGRAM" />, { mocks: [campaignHeadlineMock()], entry: '/campaigns/social/instagram?deleted=1' });
    const chip = await screen.findByTestId('campaigns-only-deleted');
    expect(chip).toHaveTextContent('Only campaigns with deleted posts');
    await waitFor(() => expect(asked()).toEqual({ channels: ['INSTAGRAM'], list_id: null, deleted_only: true }));

    fireEvent.click(within(chip).getByTestId('CancelIcon'));
    await waitFor(() => expect(asked()).toMatchObject({ deleted_only: false }));
    expect(screen.queryByTestId('campaigns-only-deleted')).not.toBeInTheDocument();
    expect(whereabouts()).toBe('/campaigns/social/instagram');
  });

  it('keep the other parts of the address when the deleted filter is taken off', async () => {
    renderCampaigns(<ChannelCampaignsPage channel="INSTAGRAM" />, { mocks: [campaignHeadlineMock()], entry: '/campaigns/social/instagram?deleted=1&tab=campaigns' });
    fireEvent.click(within(await screen.findByTestId('campaigns-only-deleted')).getByTestId('CancelIcon'));
    await waitFor(() => expect(whereabouts()).toBe('/campaigns/social/instagram?tab=campaigns'));
  });

  it('are never kept to deleted posts on a channel that has no posts, whatever the address says', async () => {
    renderCampaigns(<ChannelCampaignsPage channel="WHATSAPP" />, { mocks: [campaignHeadlineMock()], entry: '/campaigns/whatsapp?deleted=1' });
    await screen.findByTestId('table-empty');
    expect(asked()).toMatchObject({ deleted_only: false });
    expect(screen.queryByTestId('campaigns-only-deleted')).not.toBeInTheDocument();
  });

  it('are below what has to be put right on their channel', async () => {
    renderCampaigns(<ChannelCampaignsPage channel="YOUTUBE" />, { mocks: [campaignHeadlineMock()], entry: '/campaigns/social/youtube' });
    const notice = await screen.findByText('what to fix on YOUTUBE');
    expect(notice.compareDocumentPosition(screen.getByTestId('duncit-table'))).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it('of several channels say which each is, and start one of each kind', async () => {
    __setTableRows([makeCampaign({ channel: 'WHATSAPP', stats: makeCampaignStats({ cost: 98.1 }) })]);
    renderCampaigns(<CampaignListPage channels={['EMAIL', 'WHATSAPP']} title="Messages" subtitle="All of them" />, { mocks: [campaignHeadlineMock()] });
    expect(await screen.findByTestId('cell-channel')).toHaveTextContent('WhatsApp');
    expect(screen.getByTestId('cell-cost')).toHaveTextContent('₹98.10');
    expect(screen.getByRole('button', { name: 'New campaign: Email' })).toBeInTheDocument();
  });
});

describe('the strip above them', () => {
  it('counts the last thirty days against the thirty before', async () => {
    const onRequest = vi.fn();
    renderList([campaignHeadlineMock(undefined, { onRequest })]);
    expect(await screen.findByTestId('kpi-open_rate')).toHaveTextContent('50%');
    expect(screen.getByTestId('kpi-sent')).toHaveTextContent('Down 10%');
    expect(screen.getByText('Last 30 days, against the 30 before')).toBeInTheDocument();
    expect(screen.queryByTestId('kpi-cost')).not.toBeInTheDocument();
    const { channels, from, to } = onRequest.mock.calls[0][0] as { channels: string[]; from: string; to: string };
    expect(channels).toEqual(['EMAIL']);
    expect(Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000)).toBe(30);
  });

  it('adds what WhatsApp cost', async () => {
    renderCampaigns(<ChannelCampaignsPage channel="WHATSAPP" />, { mocks: [campaignHeadlineMock()] });
    expect(await screen.findByTestId('kpi-cost')).toHaveTextContent('₹109.00');
  });

  it('counts posts, and whom they reached, on a network', async () => {
    const headline = makeCampaignDashboard({ totals: makeFigures({ sent: 6, opened: 12400, clicked: 310 }) });
    renderCampaigns(<ChannelCampaignsPage channel="INSTAGRAM" />, { mocks: [campaignHeadlineMock(headline)] });
    expect(await screen.findByTestId('kpi-opened')).toHaveTextContent('12,400');
    expect(screen.getByTestId('kpi-sent')).toHaveTextContent('Posts out');
    expect(screen.getByTestId('kpi-click_rate')).toHaveTextContent('2.5%');
    expect(screen.queryByTestId('kpi-open_rate')).not.toBeInTheDocument();
  });

  it('waits on its own, and says when it cannot be read; the campaigns are still there', async () => {
    renderList([campaignHeadlineMock(undefined, { failWith: 'Not today' })]);
    expect(screen.getByTestId('campaign-kpis-loading')).toBeInTheDocument();
    expect(await screen.findByText('Not today')).toBeInTheDocument();
    expect(tableById('marketing-campaigns-email')).toBeInTheDocument();
  });
});

describe('what can be done with a row', () => {
  const onRequest = vi.fn();
  const options: CampaignMockOptions = { onRequest };
  const answer = makeCampaign({ state: 'PAUSED' });

  it.each([
    ['PAUSE', 'Pause', campaignActionMock(PAUSE_CAMPAIGN, 'pauseCampaign', answer, options), 'Campaign paused.'],
    ['RESUME', 'Resume', campaignActionMock(RESUME_CAMPAIGN, 'resumeCampaign', answer, options), 'The campaign is going out again.'],
    ['CANCEL', 'Cancel campaign', campaignActionMock(CANCEL_CAMPAIGN, 'cancelCampaign', answer, options), 'Campaign cancelled.'],
    ['RETRY', 'Try failed again', campaignActionMock(RETRY_CAMPAIGN, 'retryCampaign', answer, options), 'Trying again now.'],
    ['END', 'End now', campaignActionMock(END_CAMPAIGN, 'endCampaign', answer, options), 'Campaign ended.'],
    ['DELETE', 'Delete', deleteCampaignMock(options), '“Diwali offer” deleted.'],
  ] as const)('%s is asked about, done and said', async (action, label, mock, done) => {
    await doAction(action, label, mock);
    await waitFor(() => expect(toasts.notifySuccess).toHaveBeenCalledWith(done));
    expect(onRequest).toHaveBeenCalledWith({ channel: 'EMAIL', id: 'c1' });
  });

  it('LAUNCH starts it now, and the figures above are read again', async () => {
    const headline = vi.fn();
    __setTableRows([makeCampaign({ actions: ['LAUNCH'] })]);
    renderList([campaignHeadlineMock(undefined, { onRequest: headline }), launchCampaignMock(undefined, options)]);
    await screen.findByTestId('kpi-sent');
    const before = headline.mock.calls.length;
    fireEvent.click(screen.getByRole('button', { name: 'Send now' }));
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Send now' }));
    await waitFor(() => expect(toasts.notifySuccess).toHaveBeenCalledWith('The campaign is going out.'));
    expect(onRequest).toHaveBeenCalledWith({ channel: 'EMAIL', id: 'c1', schedule: { when: 'NOW' } });
    await waitFor(() => expect(headline.mock.calls.length).toBeGreaterThan(before));
  });

  it.each([
    ['CANCEL', 'Cancel campaign', 'Posts of “Weekend reels” that are not out yet never go out.'],
    ['RETRY', 'Try failed again', 'The 1 post of “Weekend reels” that was refused is tried again.'],
  ] as const)('%s speaks of posts where there are posts', async (action, label, text) => {
    __setTableRows([makePostCampaign({ actions: [action] })]);
    renderCampaigns(<ChannelCampaignsPage channel="INSTAGRAM" />, { mocks: [campaignHeadlineMock()] });
    fireEvent.click(await screen.findByRole('button', { name: label }));
    expect(await screen.findByRole('dialog')).toHaveTextContent(text);
  });

  it('is not done when the answer is no', async () => {
    __setTableRows([makeCampaign({ actions: ['PAUSE'] })]);
    renderList([campaignHeadlineMock(), campaignActionMock(PAUSE_CAMPAIGN, 'pauseCampaign', answer, options)]);
    fireEvent.click(await screen.findByRole('button', { name: 'Pause' }));
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Go back' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(onRequest).not.toHaveBeenCalled();
    expect(toasts.notifySuccess).not.toHaveBeenCalled();
  });

  it('says why when the server refuses', async () => {
    await doAction('PAUSE', 'Pause', campaignActionMock(PAUSE_CAMPAIGN, 'pauseCampaign', answer, { failWith: 'Only a campaign that is going out can be paused' }));
    await waitFor(() => expect(toasts.notifyError).toHaveBeenCalledWith('Only a campaign that is going out can be paused'));
    expect(toasts.notifySuccess).not.toHaveBeenCalled();
  });

  it('Edit and Duplicate open the wizard', async () => {
    __setTableRows([makeCampaign({ actions: ['EDIT', 'DUPLICATE'] })]);
    const first = renderList();
    fireEvent.click(await screen.findByRole('button', { name: 'Edit' }));
    expect(whereabouts()).toBe('/campaigns/email/c1/edit');
    first.unmount();
    renderList();
    fireEvent.click(await screen.findByRole('button', { name: 'Duplicate' }));
    expect(whereabouts()).toBe('/campaigns/email/new?from=c1');
  });

  it('is not Edit or Duplicate on a channel with no wizard', async () => {
    __setTableRows([makeCampaign({ channel: 'WHATSAPP', actions: ['EDIT', 'CANCEL', 'DUPLICATE'] })]);
    renderCampaigns(<ChannelCampaignsPage channel="WHATSAPP" />, { mocks: [campaignHeadlineMock()] });
    const menu = await screen.findByRole('group', { name: 'Actions for Diwali offer' });
    expect(within(menu).getAllByRole('button').map((button) => button.textContent)).toEqual(['Cancel campaign']);
  });
});

describe('what was sent before there were campaigns', () => {
  const renderPopups = (entry: string) => renderCampaigns(<ChannelCampaignsPage channel="POPUP" />, { mocks: [campaignHeadlineMock()], entry });

  it('is one tab away', async () => {
    renderPopups('/campaigns/app/popups');
    expect(screen.getByRole('heading', { name: 'App popup campaigns' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: 'Earlier' }));
    expect(await screen.findByText('earlier popups')).toBeInTheDocument();
    expect(whereabouts()).toBe('/campaigns/app/popups?selectedtab=earlier');
    expect(screen.queryByTestId('campaign-list')).not.toBeInTheDocument();
  });

  it('opens on its own tab from a link', async () => {
    renderPopups('/campaigns/app/popups?selectedtab=earlier');
    expect(await screen.findByText('earlier popups')).toBeInTheDocument();
  });

  it('has no tab where there is nothing earlier', () => {
    renderList();
    expect(screen.queryByRole('tab')).not.toBeInTheDocument();
  });
});

describe('the campaigns sent to one audience', () => {
  it.each([
    ['MARKETING_MANAGER', ['EMAIL', 'WHATSAPP', 'NOTIFICATION', 'POPUP', 'STATUS']],
    ['COMMUNICATIONS_MANAGER', ['WHATSAPP']],
  ])('are asked for by its list, on every channel a %s sends on', async (role, channels) => {
    userCtx.roles = [role];
    renderCampaigns(<AudienceCampaigns listId="l1" />);
    expect(await screen.findByTestId('table-empty')).toHaveTextContent('No campaign has been sent to this audience.');
    expect(asked()).toEqual({ channels, list_id: 'l1', deleted_only: false });
    expect(screen.getByRole('region', { name: 'Campaigns' })).toBeInTheDocument();
  });

  it('can be worked with like any other', async () => {
    __setTableRows([makeCampaign({ actions: ['DELETE'] })]);
    renderCampaigns(<AudienceCampaigns listId="l1" />, { mocks: [deleteCampaignMock()] });
    fireEvent.click(await screen.findByRole('button', { name: 'Delete' }));
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(toasts.notifySuccess).toHaveBeenCalledWith('“Diwali offer” deleted.'));
  });

  it.each([undefined, ['MARKETING_EDITOR']])('are not shown to somebody who sends on no channel: %j', (roles) => {
    userCtx.roles = roles;
    renderCampaigns(<AudienceCampaigns listId="l1" />);
    expect(screen.queryByTestId('audience-campaigns')).not.toBeInTheDocument();
  });
});
