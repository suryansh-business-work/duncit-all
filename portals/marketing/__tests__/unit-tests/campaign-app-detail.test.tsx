import { Suspense } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { renderCampaigns, settled } from '../campaign-testkit';
import { campaignActionMock, campaignDetailMock, campaignListsMock, campaignSettingsMock, makeCampaign, makeCampaignDetail, makeCampaignStats } from '../mocks';
import {
  makeNotification,
  makeNotificationSource,
  makePopup,
  makePopupSource,
  makeStatus,
  makeStatusSource,
  notificationCampaignMock,
  PICTURE,
  popupCampaignMock,
  statusCampaignMock,
  VIDEO,
} from '../mocks/app-campaigns.mock';

// Figures are read off the page here; drawing them is Chart.js's.
vi.mock('react-chartjs-2', () => ({ Line: () => null, Bar: () => null }));
const toasts = vi.hoisted(() => ({ notifyError: vi.fn(), notifySuccess: vi.fn() }));
vi.mock('@duncit/dialogs', async (importOriginal) => ({ ...(await importOriginal<typeof import('@duncit/dialogs')>()), ...toasts }));

import NotificationContentPanel from '../../src/pages/campaigns/app/notification/NotificationContentPanel';
import NotificationOverview from '../../src/pages/campaigns/app/overview/NotificationOverview';
import ShownOverview from '../../src/pages/campaigns/app/overview/ShownOverview';
import PopupContentPanel from '../../src/pages/campaigns/app/popup/PopupContentPanel';
import StatusContentPanel from '../../src/pages/campaigns/app/status/StatusContentPanel';
import { CHANNEL_PATH, type AppChannel } from '../../src/pages/campaigns/channels';
import CampaignDetailPage from '../../src/pages/campaigns/detail/CampaignDetailPage';
import { END_CAMPAIGN, type CampaignDetail, type CampaignRow } from '../../src/pages/campaigns/queries';
import { screensOf } from '../../src/pages/campaigns/registry';

const LATER = '2026-12-12T04:30:00.000Z';

const detailOf = (channel: AppChannel, campaign: Partial<CampaignRow> = {}, over: Partial<CampaignDetail> = {}): CampaignDetail =>
  makeCampaignDetail({
    campaign: makeCampaign({ channel, actions: [], ...campaign, stats: makeCampaignStats({ sent: 900, dismissed: 45, ...campaign.stats }) }),
    skips: [{ reason: 'NO_ACCOUNT', count: 372 }],
    ...over,
  });

const renderPage = (channel: AppChannel, mocks: MockedResponse[], tab = '') => {
  const search = tab && `?selectedtab=${tab}`;
  return renderCampaigns(<CampaignDetailPage channel={channel} />, { mocks, entry: `${CHANNEL_PATH[channel]}/c1${search}`, path: `${CHANNEL_PATH[channel]}/:id` });
};

const facts = () => screen.findByTestId('content-facts');

beforeEach(() => {
  vi.clearAllMocks();
});
afterEach(() => {
  vi.useRealTimers();
});

describe('what each channel of the app has of its own', () => {
  it.each(['NOTIFICATION', 'POPUP', 'STATUS'] as const)('%s is a wizard, a content tab, an addition to the overview and what came before', (channel) => {
    expect(Object.keys(screensOf(channel))).toEqual(['Wizard', 'Content', 'Overview', 'Earlier']);
  });

  it.each([
    ['NOTIFICATION', 'A push notification to people with a Duncit account.'],
    ['POPUP', 'A popup people see when they open the app.'],
    ['STATUS', 'A status shown on the home screen of the app.'],
  ] as const)('%s starts in a wizard of its own', async (channel, summary) => {
    const { Wizard } = screensOf(channel);
    renderCampaigns(<Suspense fallback={null}>{Wizard && <Wizard />}</Suspense>, { mocks: [campaignSettingsMock(), campaignListsMock()], entry: `${CHANNEL_PATH[channel]}/new` });
    expect(await screen.findByRole('heading', { name: 'New campaign' })).toBeInTheDocument();
    expect(screen.getByText(summary)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Android app' })).toHaveAttribute('aria-pressed', 'true');
  });
});

describe('a notification that went out', () => {
  const page = (mocks: MockedResponse[] = [notificationCampaignMock()], tab = '') => renderPage('NOTIFICATION', [campaignDetailMock(detailOf('NOTIFICATION')), ...mocks], tab);
  const overview = (mocks: MockedResponse[], detail = detailOf('NOTIFICATION')) => renderCampaigns(<NotificationOverview campaignId="c1" detail={detail} />, { mocks });

  it('says what became of its push, and who was left out and why', async () => {
    page();
    expect(await screen.findByTestId('kpi-inbox')).toHaveTextContent('In their notifications900');
    expect(screen.getByTestId('kpi-push-delivered')).toHaveTextContent('Push delivered700');
    expect(screen.getByTestId('kpi-push-refused')).toHaveTextContent('Push refused12');
    expect(screen.getByTestId('skip-NO_ACCOUNT')).toHaveTextContent('372');
  });

  it('counts what can happen in an app, and nothing that cannot', async () => {
    page();
    expect(await screen.findByTestId('kpi-opens')).toHaveTextContent('610');
    expect(screen.getByTestId('kpi-clicks')).toHaveTextContent('120');
    expect(screen.getByTestId('kpi-skipped')).toHaveTextContent('372');
    expect(screen.getByTestId('kpi-failed')).toHaveTextContent('12');
    expect(screen.getByTestId('kpi-revenue')).toHaveTextContent('₹5,499.50');
    for (const key of ['replied', 'unsubscribed', 'machine', 'cost']) expect(screen.queryByTestId(`kpi-${key}`)).not.toBeInTheDocument();
  });

  it('with no push has none to count', async () => {
    overview([notificationCampaignMock(makeNotificationSource({}, { notification: makeNotification({ silent: true }) }))]);
    expect(await screen.findByTestId('kpi-inbox')).toBeInTheDocument();
    expect(screen.queryByTestId('kpi-push-delivered')).not.toBeInTheDocument();
  });

  it('that left nobody out says nothing of it', async () => {
    overview([notificationCampaignMock()], detailOf('NOTIFICATION', {}, { skips: [] }));
    expect(await screen.findByTestId('kpi-inbox')).toBeInTheDocument();
    expect(screen.queryByTestId('skip-reasons')).not.toBeInTheDocument();
  });

  it('is counted again while it is going out, and left alone once it has', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const read = vi.fn();
    overview(
      [
        notificationCampaignMock(makeNotificationSource({}, { push_delivered: 10 }), { onRequest: read, times: 1 }),
        notificationCampaignMock(makeNotificationSource({}, { push_delivered: 250 }), { onRequest: read }),
      ],
      detailOf('NOTIFICATION', { state: 'SENDING' }),
    );
    await waitFor(() => expect(screen.getByTestId('kpi-push-delivered')).toHaveTextContent('10'));
    await act(() => vi.advanceTimersByTimeAsync(10_500));
    await waitFor(() => expect(screen.getByTestId('kpi-push-delivered')).toHaveTextContent('250'));
    expect(read).toHaveBeenCalledTimes(2);
    expect(read).toHaveBeenCalledWith({ id: 'c1' });
  });

  it('is asked about once when it is not going out', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const read = vi.fn();
    overview([notificationCampaignMock(undefined, { onRequest: read })]);
    await waitFor(() => expect(screen.getByTestId('kpi-inbox')).toBeInTheDocument());
    await act(() => vi.advanceTimersByTimeAsync(30_000));
    expect(read).toHaveBeenCalledTimes(1);
  });

  it('says why its push cannot be counted, and still who was left out', async () => {
    overview([notificationCampaignMock(undefined, { failWith: 'Not today' })]);
    expect(await screen.findByText('Not today')).toBeInTheDocument();
    expect(screen.queryByTestId('kpi-inbox')).not.toBeInTheDocument();
    expect(screen.getByTestId('skip-NO_ACCOUNT')).toBeInTheDocument();
  });

  it('has nothing to say before it goes', async () => {
    const read = vi.fn();
    overview([notificationCampaignMock(undefined, { onRequest: read })], detailOf('NOTIFICATION', { state: 'DRAFT' }));
    await settled();
    expect(screen.queryByTestId('kpi-inbox')).not.toBeInTheDocument();
    expect(screen.queryByTestId('skip-reasons')).not.toBeInTheDocument();
    expect(read).not.toHaveBeenCalled();
  });

  it('shows what it said, on which devices and at any hour', async () => {
    page([notificationCampaignMock()], 'content');
    const said = await facts();
    expect(said).toHaveTextContent('TitlePods this weekend');
    expect(said).toHaveTextContent('MessageSee what is on near you');
    expect(said).toHaveTextContent('Link/pod-ideas');
    expect(said).toHaveTextContent('PushYes');
    expect(said).toHaveTextContent('Shown onAndroid app, iOS app');
    expect(said).toHaveTextContent('Quiet hoursSend inside quiet hours too');
    const push = screen.getByTestId('push-on-ANDROID');
    expect(push).toHaveTextContent('Pods this weekend');
    expect(within(push).getByRole('img', { name: 'The picture as people see it' })).toHaveAttribute('src', PICTURE);
    // Nothing is written here: it is what was sent.
    const tab = screen.getByRole('tabpanel');
    expect(within(tab).queryByRole('textbox')).not.toBeInTheDocument();
    expect(within(tab).queryByRole('button', { name: 'Send me a test' })).not.toBeInTheDocument();
  });

  const content = (mocks: MockedResponse[]) => renderCampaigns(<NotificationContentPanel campaignId="c1" detail={detailOf('NOTIFICATION')} />, { mocks });

  it('says nothing of quiet hours it kept, and shows no push it did not make', async () => {
    content([notificationCampaignMock(makeNotificationSource({}, { ignore_quiet: false, notification: makeNotification({ image_url: '', link_url: '', silent: true }) }))]);
    const said = await facts();
    expect(said).not.toHaveTextContent('Quiet hours');
    expect(said).toHaveTextContent('PushInbox only, no push');
    expect(screen.getByText('No push is sent. It waits in their notifications.')).toBeInTheDocument();
    expect(screen.queryByTestId('push-on-ANDROID')).not.toBeInTheDocument();
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
  });

  it('kept without a device is shown on each of them', async () => {
    content([notificationCampaignMock(makeNotificationSource({}, { devices: [] }))]);
    expect(await facts()).toHaveTextContent('Shown on—');
    expect(screen.getAllByRole('button').map((button) => button.getAttribute('aria-label'))).toEqual(['Mobile website', 'Android app', 'iOS app']);
  });

  it('says when it cannot be read, and when nothing of it was written', async () => {
    const first = content([notificationCampaignMock(undefined, { failWith: 'Campaign not found' })]);
    expect(await screen.findByText('Campaign not found')).toBeInTheDocument();
    first.unmount();
    const second = content([notificationCampaignMock(makeNotificationSource({}, null))]);
    expect(await screen.findByText('This campaign has not been written yet.')).toBeInTheDocument();
    second.unmount();
    content([notificationCampaignMock(makeNotificationSource({}, { notification: null }))]);
    expect(await screen.findByText('This campaign has not been written yet.')).toBeInTheDocument();
  });
});

describe('a popup on air', () => {
  const live = (campaign: Partial<CampaignRow> = {}) => detailOf('POPUP', { state: 'LIVE', ends_at: LATER, actions: ['END', 'DUPLICATE'], ...campaign });

  it('says who it is shown to, who closed it and until when', async () => {
    renderPage('POPUP', [campaignDetailMock(live()), popupCampaignMock()]);
    expect(await screen.findByTestId('kpi-shown-to')).toHaveTextContent('Shown to900');
    expect(screen.getByTestId('kpi-dismissed')).toHaveTextContent('Closed it45');
    expect(screen.getByTestId('kpi-on-air')).toHaveTextContent('On air until12 Dec 2026 · 10:00');
    expect(screen.getByTestId('skip-NO_ACCOUNT')).toBeInTheDocument();
    expect(screen.getByTestId('campaign-facts')).toHaveTextContent('Ends12 Dec 2026 · 10:00');
  });

  it('can be ended there and then, once that is meant', async () => {
    const ended = vi.fn();
    renderPage('POPUP', [
      campaignDetailMock(live(), { times: 1 }),
      campaignActionMock(END_CAMPAIGN, 'endCampaign', makeCampaign({ channel: 'POPUP', state: 'ENDED', actions: ['DUPLICATE'] }), { onRequest: ended }),
      campaignDetailMock(detailOf('POPUP', { state: 'ENDED', ends_at: LATER, actions: ['DUPLICATE'] })),
    ]);
    await screen.findByTestId('kpi-on-air');
    const actions = screen.getByRole('group', { name: 'Actions for Diwali offer' });
    fireEvent.click(within(actions).getByRole('button', { name: 'End now' }));
    const dialog = await screen.findByRole('dialog');
    expect(ended).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole('button', { name: 'End now' }));
    await waitFor(() => expect(toasts.notifySuccess).toHaveBeenCalledWith('Campaign ended.'));
    expect(ended).toHaveBeenCalledWith({ channel: 'POPUP', id: 'c1' });
    await waitFor(() => expect(screen.queryByTestId('kpi-on-air')).not.toBeInTheDocument());
    expect(screen.getByTestId('kpi-shown-to')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'End now' })).not.toBeInTheDocument();
  });

  it('has nothing to say before it starts', async () => {
    renderCampaigns(<ShownOverview campaignId="c1" detail={detailOf('POPUP', { state: 'DRAFT' })} />);
    await settled();
    expect(screen.queryByTestId('kpi-shown-to')).not.toBeInTheDocument();
    expect(screen.queryByTestId('skip-reasons')).not.toBeInTheDocument();
  });

  it('shows what it shows, on which devices and until when', async () => {
    renderPage('POPUP', [campaignDetailMock(live()), popupCampaignMock(makePopupSource({ state: 'LIVE' }, { ends_at: LATER }))], 'content');
    const said = await facts();
    expect(said).toHaveTextContent('Button textSee pods');
    expect(said).toHaveTextContent('Button link/pod-ideas');
    expect(said).toHaveTextContent('Show a close buttonYes');
    expect(said).toHaveTextContent('Shown onAndroid app, iOS app');
    expect(said).toHaveTextContent('On air until12 Dec 2026 · 10:00');
    const phone = screen.getByRole('region', { name: 'The popup on a phone' });
    expect(within(phone).getByRole('img', { name: 'The picture as people see it' })).toHaveAttribute('src', PICTURE);
    expect(phone).toHaveTextContent('See pods');
  });

  const content = (mocks: MockedResponse[]) => renderCampaigns(<PopupContentPanel campaignId="c1" detail={detailOf('POPUP')} />, { mocks });

  it('with no button has nothing under its picture', async () => {
    content([popupCampaignMock(makePopupSource({}, { popup: makePopup({ cta_label: '', cta_url: '' }) }))]);
    expect(await facts()).toHaveTextContent('Button text—');
    expect(screen.getByRole('region', { name: 'The popup on a phone' })).toHaveTextContent('');
    expect(screen.getByTestId('popup-preview').childElementCount).toBe(1);
  });

  it('that has not started runs for the settings’ days, or until somebody ends it', async () => {
    const first = content([popupCampaignMock()]);
    expect(await facts()).toHaveTextContent('On air untilAfter the days Campaign Settings say');
    first.unmount();
    content([popupCampaignMock(makePopupSource({}, { open_ended: true }))]);
    expect(await facts()).toHaveTextContent('On air untilSomebody ends it');
  });

  it('says when nothing of it was written', async () => {
    content([popupCampaignMock(makePopupSource({}, { popup: null }))]);
    expect(await screen.findByText('This campaign has not been written yet.')).toBeInTheDocument();
  });
});

describe('a status on air', () => {
  it('says who it is shown to and until when; nobody closes one', async () => {
    renderPage('STATUS', [campaignDetailMock(detailOf('STATUS', { state: 'LIVE', ends_at: null })), statusCampaignMock()]);
    expect(await screen.findByTestId('kpi-shown-to')).toHaveTextContent('900');
    expect(screen.getByTestId('kpi-on-air')).toHaveTextContent('Somebody ends it');
    expect(screen.queryByTestId('kpi-dismissed')).not.toBeInTheDocument();
  });

  it('shows its slide, a video with a track for its captions', async () => {
    renderPage('STATUS', [campaignDetailMock(detailOf('STATUS')), statusCampaignMock()], 'content');
    const said = await facts();
    expect(said).toHaveTextContent('MediaVideo');
    expect(said).toHaveTextContent('CaptionHappy Diwali');
    expect(said).toHaveTextContent('Tap-through link/pod-ideas');
    const phone = screen.getByRole('region', { name: 'The status on a phone' });
    const video = within(phone).getByLabelText('The video as people see it');
    expect(video).toHaveAttribute('src', VIDEO);
    expect(video).toHaveAttribute('controls');
    expect(video.querySelector('track')).toHaveAttribute('kind', 'captions');
    expect(phone).toHaveTextContent('Happy Diwali');
    expect(phone).toHaveTextContent('See more');
  });

  it('is a picture with nothing said and nowhere to go when that is all it is', async () => {
    renderCampaigns(<StatusContentPanel campaignId="c1" detail={detailOf('STATUS')} />, {
      mocks: [statusCampaignMock(makeStatusSource({}, { status: makeStatus({ media_url: PICTURE, media_type: 'IMAGE', caption: '', link_url: '' }) }))],
    });
    expect(await facts()).toHaveTextContent('Caption—');
    const phone = screen.getByRole('region', { name: 'The status on a phone' });
    expect(within(phone).getByRole('img', { name: 'The picture as people see it' })).toHaveAttribute('src', PICTURE);
    expect(phone).not.toHaveTextContent('See more');
  });

  it('says when nothing of it was written', async () => {
    renderCampaigns(<StatusContentPanel campaignId="c1" detail={detailOf('STATUS')} />, { mocks: [statusCampaignMock(makeStatusSource({}, { status: null }))] });
    expect(await screen.findByText('This campaign has not been written yet.')).toBeInTheDocument();
  });
});
