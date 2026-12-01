import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { renderCampaigns, whereabouts } from '../campaign-testkit';
import { campaignHeadlineMock, campaignRecipientMock, launchCampaignMock, makeCampaign, makeCampaignRecipient } from '../mocks';
import { __setTableRows } from './table-mock';

vi.mock('@duncit/table', () => import('./table-mock'));
vi.mock('@duncit/user-context', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/user-context')>()),
  useUserData: () => ({ user: { user_id: 'u1', roles: ['MARKETING_MANAGER'] } }),
}));

import { CHANNEL_PATH, type AppChannel } from '../../src/pages/campaigns/channels';
import RecipientsTab from '../../src/pages/campaigns/detail/recipients/RecipientsTab';
import ChannelCampaignsPage from '../../src/pages/campaigns/list/ChannelCampaignsPage';

const LATER = '2026-12-12T04:30:00.000Z';
const APP = ['NOTIFICATION', 'POPUP', 'STATUS'] as const;

const renderList = (channel: AppChannel) => renderCampaigns(<ChannelCampaignsPage channel={channel} />, { mocks: [campaignHeadlineMock()], entry: CHANNEL_PATH[channel] });
const renderPeople = (channel: AppChannel, mocks: MockedResponse[] = []) => renderCampaigns(<RecipientsTab campaign={makeCampaign({ channel })} />, { mocks });

const cell = (row: HTMLElement, field: string) => within(row).getByTestId(`cell-${field}`);

beforeEach(() => {
  __setTableRows([]);
});

describe('the campaigns of the app', () => {
  it.each(['POPUP', 'STATUS'] as const)('%s say until when each is shown', async (channel) => {
    __setTableRows([makeCampaign({ channel, state: 'LIVE', ends_at: LATER }), makeCampaign({ id: 'c2', channel, state: 'LIVE', ends_at: null })]);
    renderList(channel);
    const [dated, open] = await screen.findAllByTestId('table-row');
    expect(cell(dated, 'ends_at')).toHaveTextContent(LATER);
    expect(cell(open, 'ends_at')).toHaveTextContent('');
  });

  it('NOTIFICATION are sent, and end when they have been', async () => {
    __setTableRows([makeCampaign({ channel: 'NOTIFICATION' })]);
    renderList('NOTIFICATION');
    expect(within(await screen.findByTestId('table-row')).queryByTestId('cell-ends_at')).not.toBeInTheDocument();
  });

  it.each(APP)('%s start in their wizard, beside what came before', async (channel) => {
    renderList(channel);
    expect(screen.getByRole('tab', { name: 'Earlier' })).toBeInTheDocument();
    fireEvent.click(await screen.findByRole('button', { name: 'New campaign' }));
    expect(whereabouts()).toBe(`${CHANNEL_PATH[channel]}/new`);
  });

  it.each(APP)('%s can be changed and duplicated there', async (channel) => {
    __setTableRows([makeCampaign({ channel, actions: ['EDIT', 'DUPLICATE'] })]);
    const first = renderList(channel);
    fireEvent.click(await screen.findByRole('button', { name: 'Edit' }));
    expect(whereabouts()).toBe(`${CHANNEL_PATH[channel]}/c1/edit`);
    first.unmount();
    renderList(channel);
    fireEvent.click(await screen.findByRole('button', { name: 'Duplicate' }));
    expect(whereabouts()).toBe(`${CHANNEL_PATH[channel]}/new?from=c1`);
  });
});

describe('starting one from its row', () => {
  it.each([
    ['POPUP', 'Show now', 'Show this campaign now?', '“Diwali offer” goes on air right away.'],
    ['STATUS', 'Show now', 'Show this campaign now?', '“Diwali offer” goes on air right away.'],
    ['NOTIFICATION', 'Send now', 'Send this campaign now?', '“Diwali offer” starts going out right away.'],
  ] as const)('%s is called what it does: %s', async (channel, label, title, text) => {
    const launched = vi.fn();
    __setTableRows([makeCampaign({ channel, state: 'DRAFT', actions: ['LAUNCH'] })]);
    renderCampaigns(<ChannelCampaignsPage channel={channel} />, { mocks: [campaignHeadlineMock(), launchCampaignMock(undefined, { onRequest: launched })], entry: CHANNEL_PATH[channel] });
    fireEvent.click(await screen.findByRole('button', { name: label }));
    const dialog = await screen.findByRole('dialog', { name: title });
    expect(dialog).toHaveTextContent(text);
    fireEvent.click(within(dialog).getByRole('button', { name: label }));
    await waitFor(() => expect(launched).toHaveBeenCalledWith({ channel, id: 'c1', schedule: { when: 'NOW' } }));
  });
});

describe('the people of a notification', () => {
  it('say which of their devices took its push', async () => {
    __setTableRows([makeCampaignRecipient({ push_devices: ['ANDROID', 'IOS'] }), makeCampaignRecipient({ id: 'r2', push_devices: [] }), makeCampaignRecipient({ id: 'r3', push_devices: null })]);
    renderPeople('NOTIFICATION');
    const [pushed, none, unknown] = await screen.findAllByTestId('table-row');
    expect(cell(pushed, 'push_devices')).toHaveTextContent('Android app, iOS app');
    expect(cell(none, 'push_devices')).toHaveTextContent('—');
    expect(cell(unknown, 'push_devices')).toHaveTextContent('—');
    expect(cell(pushed, 'dismissed_at')).toBeInTheDocument();
  });

  it.each(['POPUP', 'STATUS'] as const)('are asked that of no %s', async (channel) => {
    __setTableRows([makeCampaignRecipient()]);
    renderPeople(channel);
    expect(within(await screen.findByTestId('table-row')).queryByTestId('cell-push_devices')).not.toBeInTheDocument();
  });

  const open = async (channel: AppChannel, push_devices: ReturnType<typeof makeCampaignRecipient>['push_devices']) => {
    const recipient = makeCampaignRecipient({ push_devices });
    __setTableRows([recipient]);
    renderPeople(channel, [campaignRecipientMock(recipient)]);
    fireEvent.click(await screen.findByText('rowclick-0'));
    const drawer = await screen.findByRole('dialog');
    await within(drawer).findByTestId('campaign-timeline');
    return drawer;
  };

  it('each say it on their own page', async () => {
    const drawer = await open('NOTIFICATION', ['WEB', 'IOS']);
    expect(drawer).toHaveTextContent('Push taken onMobile website, iOS app');
  });

  it('each say so when none did', async () => {
    expect(await open('NOTIFICATION', null)).toHaveTextContent('Push taken on—');
  });

  it('are the only ones it is said of', async () => {
    expect(await open('POPUP', null)).not.toHaveTextContent('Push taken on');
  });
});
