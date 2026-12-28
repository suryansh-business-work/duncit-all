import { Suspense } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { renderCampaigns, settled } from '../campaign-testkit';
import { campaignDetailMock, campaignListsMock, campaignSettingsMock, makeCampaign, makeCampaignDetail, makeCampaignLink, makeCampaignStats } from '../mocks';
import {
  aisensyCatalogueMock,
  makeAisensyTemplate,
  makeWallet,
  makeWhatsappSource,
  messageSetupMock,
  OUR_BUTTON,
  ratesMock,
  syncWhatsappMock,
  TRACKED_BASE,
  trackedBaseMock,
  walletMock,
  whatsappCampaignMock,
} from '../mocks/whatsapp-campaigns.mock';

const toasts = vi.hoisted(() => ({ notifyError: vi.fn(), notifySuccess: vi.fn() }));
vi.mock('@duncit/dialogs', async (importOriginal) => ({ ...(await importOriginal<typeof import('@duncit/dialogs')>()), ...toasts }));

import type { CampaignDetail, CampaignRow } from '../../src/pages/campaigns/queries';
import { screensOf } from '../../src/pages/campaigns/registry';
import WhatsappContentPanel from '../../src/pages/campaigns/whatsapp/WhatsappContentPanel';
import WhatsappOverview from '../../src/pages/campaigns/whatsapp/WhatsappOverview';

const detailOf = (campaign: Partial<CampaignRow> = {}, over: Partial<CampaignDetail> = {}): CampaignDetail =>
  makeCampaignDetail({ campaign: makeCampaign({ channel: 'WHATSAPP', ...campaign }), ...over });

const renderContent = (mocks: MockedResponse[], detail = detailOf()) => renderCampaigns(<WhatsappContentPanel campaignId="c1" detail={detail} />, { mocks });
const renderOverview = (mocks: MockedResponse[], detail = detailOf()) => renderCampaigns(<WhatsappOverview campaignId="c1" detail={detail} />, { mocks });
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

beforeEach(() => {
  vi.clearAllMocks();
});
afterEach(() => {
  vi.useRealTimers();
});

describe('what the channel has of its own', () => {
  it('is a wizard, a content tab and an addition to the overview', () => {
    expect(Object.keys(screensOf('WHATSAPP'))).toEqual(['Wizard', 'Content', 'Overview']);
  });

  it('is fetched when it is opened, each its own', async () => {
    const { Wizard, Content, Overview } = screensOf('WHATSAPP');
    if (!Wizard || !Content || !Overview) throw new Error('a screen is missing');
    const page = renderCampaigns(
      <Suspense fallback={null}>
        <Overview campaignId="c1" detail={detailOf()} />
        <Content campaignId="c1" detail={detailOf()} />
      </Suspense>,
      { mocks: [whatsappCampaignMock(), aisensyCatalogueMock()] },
    );
    expect(await screen.findByTestId('kpi-spent')).toBeInTheDocument();
    expect(await screen.findByTestId('whatsapp-facts')).toBeInTheDocument();
    page.unmount();
    const entry = '/campaigns/whatsapp/new';
    renderCampaigns(
      <Suspense fallback={null}>
        <Wizard />
      </Suspense>,
      { mocks: [campaignListsMock(), campaignSettingsMock(), aisensyCatalogueMock(), trackedBaseMock(), messageSetupMock(), ratesMock()], entry, path: entry },
    );
    expect(await screen.findByRole('heading', { name: 'New campaign' })).toBeInTheDocument();
    expect(screen.getAllByRole('tab').map((step) => step.textContent)).toEqual(['1Audience', '2Details', '3Message', '4Review']);
  });
});

describe('what a WhatsApp campaign said', () => {
  it('is the message as it went out, with what it is made of', async () => {
    const template = makeAisensyTemplate({ cta_buttons: [OUR_BUTTON], buttons: ['Book now'], header_format: 'IMAGE' });
    const source = makeWhatsappSource(
      { state: 'SENT' },
      { media: { url: 'https://cdn.test/a.jpg', filename: 'a.jpg' }, buttons: [{ index: 0, value: '', url: 'https://duncit.com/book' }], repeat_every_days: 7, ignore_quiet: true },
    );
    renderContent([whatsappCampaignMock(source), aisensyCatalogueMock({ templates: [template] })]);
    const facts = await screen.findByTestId('whatsapp-facts');
    expect(facts).toHaveTextContent('AiSensy campaigndiwali_offer');
    expect(facts).toHaveTextContent('Templatediwali_tpl');
    expect(facts).toHaveTextContent('CategoryMarketing');
    expect(screen.getByRole('link', { name: 'a.jpg' })).toHaveAttribute('href', 'https://cdn.test/a.jpg');
    expect(facts).toHaveTextContent('Send againEvery 7 days');
    expect(facts).toHaveTextContent('People with no nameLeft out');
    expect(facts).toHaveTextContent('Quiet hoursSend inside quiet hours too');
    expect(screen.getByText('The message that went out')).toBeInTheDocument();
    expect(screen.getByText('A value such as {{first_name}} is each person’s own.')).toBeInTheDocument();
    expect(await screen.findByText(`${TRACKED_BASE}their-own-code`)).toBeInTheDocument();
    expect(screen.getAllByText('{{first_name}}').length).toBeGreaterThan(0);
  });

  it('says little of one that says little', async () => {
    renderContent([whatsappCampaignMock(makeWhatsappSource({}, { wa_campaign_name: '', template_name: '', template_category: '', template_params: [], media: { url: 'https://cdn.test/a.jpg', filename: '' } }))], detailOf({ state: 'DRAFT' }));
    const facts = await screen.findByTestId('whatsapp-facts');
    expect(facts).toHaveTextContent('AiSensy campaign—');
    expect(facts).toHaveTextContent('Template—');
    expect(facts).toHaveTextContent('CategoryNot known');
    expect(screen.getByRole('link', { name: 'https://cdn.test/a.jpg' })).toBeInTheDocument();
    expect(facts).toHaveTextContent('Send againOnce');
    expect(facts).not.toHaveTextContent('Quiet hours');
  });

  it('is what it would say, until it has gone out', async () => {
    const source = makeWhatsappSource({ state: 'SCHEDULED' }, { buttons: [{ index: 0, value: '', url: 'https://duncit.com/book' }, { index: 1, value: 'pune', url: '' }] });
    renderContent([whatsappCampaignMock(source), aisensyCatalogueMock()], detailOf({ state: 'SCHEDULED' }, { links: [] }));
    expect(await screen.findByText('How it arrives')).toBeInTheDocument();
    expect(screen.getByText('As it would go out now.')).toBeInTheDocument();
    expect(screen.queryByText('The message that went out')).not.toBeInTheDocument();
    const links = screen.getByTestId('message-links');
    expect(links).toHaveTextContent('https://duncit.com/diwaliIn the textTracked per person');
    expect(links).toHaveTextContent('https://duncit.com/bookOn a buttonTracked per person');
    expect(screen.queryByTestId('whatsapp-sync')).not.toBeInTheDocument();
  });

  it('names the links it went out with, and how each is followed', async () => {
    const links = [makeCampaignLink({ index: 0, url: 'https://duncit.com/diwali', kind: 'TEXT' }), makeCampaignLink({ index: 1, url: 'https://duncit.com/help', kind: 'CTA' })];
    renderContent([whatsappCampaignMock(), aisensyCatalogueMock()], detailOf({}, { links }));
    const list = await screen.findByTestId('message-links');
    expect(list).toHaveTextContent('https://duncit.com/diwaliIn the textTracked per person');
    expect(list).toHaveTextContent('https://duncit.com/helpOn a buttonCounted by AiSensy');
  });

  it('says when it went out with none', async () => {
    renderContent([whatsappCampaignMock(), aisensyCatalogueMock()], detailOf({}, { links: [] }));
    expect(await screen.findByText('This campaign has no tracked links.')).toBeInTheDocument();
  });

  it('says when it cannot be read, and when nothing of it was written', async () => {
    const first = renderContent([whatsappCampaignMock(undefined, { failWith: 'Campaign not found' })]);
    expect(await screen.findByText('Campaign not found')).toBeInTheDocument();
    first.unmount();
    renderContent([whatsappCampaignMock(makeWhatsappSource({}, null))]);
    expect(await screen.findByText('This message has not been written yet.')).toBeInTheDocument();
  });
});

describe('what AiSensy says happened to it', () => {
  const before = whatsappCampaignMock(makeWhatsappSource({}, { tracked: false, synced_at: null, sync_error: 'HTTP 500' }), { times: 1 });
  const after = (sync_error = '') => whatsappCampaignMock(makeWhatsappSource({}, { tracked: true, sync_error }));

  it('is when it was last asked, and what went wrong then', async () => {
    renderContent([before, aisensyCatalogueMock()]);
    const sync = await screen.findByTestId('whatsapp-sync');
    expect(sync).toHaveTextContent('AiSensy reports on itNo. Only what people do on our own links is known.');
    expect(sync).toHaveTextContent('Last readNot read yet');
    expect(screen.getByText('Not everything could be read the last time. AiSensy says: HTTP 500')).toBeInTheDocument();
  });

  it('can be read now, and brings the page’s figures with it', async () => {
    const synced = vi.fn();
    const read = vi.fn();
    renderContent([
      whatsappCampaignMock(makeWhatsappSource({}, { tracked: false, synced_at: null, sync_error: 'HTTP 500' }), { times: 1 }),
      aisensyCatalogueMock(),
      syncWhatsappMock(undefined, { onRequest: synced }),
      campaignDetailMock(detailOf(), { onRequest: read }),
      after(),
    ]);
    await screen.findByTestId('whatsapp-sync');
    press('Read latest figures');
    await waitFor(() => expect(toasts.notifySuccess).toHaveBeenCalledWith('The latest figures are in.'));
    expect(synced).toHaveBeenCalledWith({ id: 'c1' });
    expect(read).toHaveBeenCalledWith({ channel: 'WHATSAPP', id: 'c1' });
    const sync = screen.getByTestId('whatsapp-sync');
    expect(sync).toHaveTextContent('AiSensy reports on itYes');
    expect(sync).toHaveTextContent('Last read30 Nov 2026 · 11:30');
    expect(screen.queryByText(/Not everything could be read/)).not.toBeInTheDocument();
  });

  it('does not say the figures are in when AiSensy refused half-way', async () => {
    renderContent([whatsappCampaignMock(undefined, { times: 1 }), aisensyCatalogueMock(), syncWhatsappMock(), campaignDetailMock(detailOf()), after('HTTP 429')]);
    await screen.findByTestId('whatsapp-sync');
    press('Read latest figures');
    expect(await screen.findByText('Not everything could be read the last time. AiSensy says: HTTP 429')).toBeInTheDocument();
    expect(toasts.notifySuccess).not.toHaveBeenCalled();
  });

  it('says when it could not be asked', async () => {
    renderContent([whatsappCampaignMock(), aisensyCatalogueMock(), syncWhatsappMock(undefined, { failWith: 'You cannot do that' })]);
    await screen.findByTestId('whatsapp-sync');
    press('Read latest figures');
    await waitFor(() => expect(toasts.notifyError).toHaveBeenCalledWith('You cannot do that'));
  });
});

describe('what it adds to the overview', () => {
  it('is what it cost, and who was left out and why', async () => {
    renderOverview([whatsappCampaignMock()], detailOf({ stats: makeCampaignStats({ sent: 900, cost: 981, clicked: 90, conversions: 9 }) }));
    expect(await screen.findByTestId('kpi-spent')).toHaveTextContent('Cost so far₹981.00Estimate for 900 messages sent, before tax. AiSensy has not billed them yet.');
    expect(screen.getByTestId('kpi-rate')).toHaveTextContent('₹1.09Marketing');
    expect(screen.getByTestId('kpi-per-click')).toHaveTextContent('₹10.90');
    expect(screen.getByTestId('kpi-wallet-before')).toHaveTextContent('₹5,000.00');
    expect(screen.queryByTestId('kpi-wallet-now')).not.toBeInTheDocument();
    expect(screen.getByTestId('skip-OPTED_OUT')).toHaveTextContent('372');
    expect(screen.queryByTestId('failure-reasons')).not.toBeInTheDocument();
  });

  it('is what AiSensy billed, and why messages failed in plain words over WhatsApp’s own', async () => {
    const failures = [
      { code: '131049', reason: 'Healthy ecosystem engagement', count: 68 },
      { code: '', reason: 'Invalid number', count: 4 },
    ];
    renderOverview([whatsappCampaignMock(makeWhatsappSource({}, { billed_cost: 78.48, billed_messages: 72, failures }))]);
    expect(await screen.findByTestId('kpi-spent')).toHaveTextContent('₹78.48Billed by AiSensy for 72 delivered messages');
    expect(screen.getByText('Why messages failed')).toBeInTheDocument();
    const known = screen.getByTestId('failure-131049');
    expect(known).toHaveTextContent('Wait at least a day before you try again.68');
    expect(known).toHaveTextContent('WhatsApp said (131049): Healthy ecosystem engagement');
    expect(screen.getByTestId('failure-other').textContent).toBe('Invalid number4');
  });

  it('is nothing of a draft', async () => {
    const onRequest = vi.fn();
    renderOverview([whatsappCampaignMock(undefined, { onRequest })], detailOf({ state: 'DRAFT' }));
    await settled();
    expect(screen.queryByTestId('kpi-spent')).not.toBeInTheDocument();
    expect(onRequest).not.toHaveBeenCalled();
  });

  it('has the wallet and the day’s limit while it waits for its time', async () => {
    renderOverview([whatsappCampaignMock(), walletMock()], detailOf({ state: 'SCHEDULED' }, { skips: [] }));
    expect(await screen.findByTestId('kpi-wallet-now')).toHaveTextContent('₹5,000.00');
    expect(screen.getByTestId('kpi-daily-limit')).toHaveTextContent('1,000');
    expect(screen.queryByTestId('skip-reasons')).not.toBeInTheDocument();
  });

  it('leaves out a wallet that could not be read', async () => {
    renderOverview([whatsappCampaignMock(), walletMock(makeWallet({ error: 'HTTP 500' }))], detailOf({ state: 'PAUSED' }));
    expect(await screen.findByTestId('kpi-spent')).toBeInTheDocument();
    await settled();
    expect(screen.queryByTestId('kpi-wallet-now')).not.toBeInTheDocument();
  });

  it('is read again while it goes out, for what the wallet held as it started', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    renderOverview(
      [whatsappCampaignMock(makeWhatsappSource({}, { wallet_before: null }), { times: 1 }), whatsappCampaignMock(), walletMock()],
      detailOf({ state: 'SENDING', stats: makeCampaignStats({ pending: 100 }) }),
    );
    expect(await screen.findByTestId('kpi-wallet-before')).toHaveTextContent('—Not read when it started');
    expect(screen.getByTestId('kpi-to-come')).toHaveTextContent('₹109.00For the 100 people left, before tax');
    await act(() => vi.advanceTimersByTimeAsync(10_500));
    await waitFor(() => expect(screen.getByTestId('kpi-wallet-before')).toHaveTextContent('₹5,000.00'));
  });

  it('says when it cannot be read', async () => {
    renderOverview([whatsappCampaignMock(undefined, { failWith: 'Campaign not found' })], detailOf({}, { skips: [] }));
    expect(await screen.findByText('Campaign not found')).toBeInTheDocument();
  });

  it('has nothing to say of what it costs when nothing of it was written', async () => {
    renderOverview([whatsappCampaignMock(makeWhatsappSource({}, null))]);
    await settled();
    expect(screen.queryByTestId('kpi-spent')).not.toBeInTheDocument();
    expect(screen.getByTestId('skip-reasons')).toBeInTheDocument();
  });
});
