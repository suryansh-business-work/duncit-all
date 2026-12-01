import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { renderCampaigns, settled } from '../campaign-testkit';
import { audienceCheckMock, campaignListsMock, campaignSettingsMock, makeAudienceCheck } from '../mocks';
import {
  aisensyCatalogueMock,
  estimateMock,
  makeAisensyTemplate,
  makeEstimate,
  makeWallet,
  makeWhatsappSource,
  messageSetupMock,
  OUR_BUTTON,
  ratesMock,
  saveWhatsappCampaignMock,
  sendTestMock,
  trackedBaseMock,
  whatsappCampaignMock,
} from '../mocks/whatsapp-campaigns.mock';

const userCtx = vi.hoisted(() => ({ user: null as Record<string, unknown> | null }));
vi.mock('@duncit/user-context', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/user-context')>()),
  useUserData: () => ({ user: userCtx.user }),
}));
const toasts = vi.hoisted(() => ({ notifyError: vi.fn(), notifySuccess: vi.fn() }));
vi.mock('@duncit/dialogs', async (importOriginal) => ({ ...(await importOriginal<typeof import('@duncit/dialogs')>()), ...toasts }));

import SendTestDialog from '../../src/pages/campaigns/whatsapp/message/SendTestDialog';
import type { WhatsappEstimate, WhatsappMessageInput } from '../../src/pages/campaigns/whatsapp/queries';
import WhatsappWizardPage from '../../src/pages/campaigns/whatsapp/WhatsappWizardPage';

const SLOW = { timeout: 5_000 };

/** What one message comes to. */
const one = (over: Partial<WhatsappEstimate> = {}): WhatsappEstimate => makeEstimate({ messages: 1, subtotal: 1.09, tax: 0.2, total: 1.29, balance_after: 4_998.71, ...over });
const ofOne = { when: (variables: Record<string, unknown>) => variables.messages === 1 };
const ofMany = { when: (variables: Record<string, unknown>) => variables.messages !== 1 };

const box = (name: string | RegExp) => screen.findByRole('textbox', { name }, SLOW);
const type = (element: HTMLElement, value: string) => fireEvent.change(element, { target: { value } });
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const dialog = () => screen.findByRole('dialog', { name: 'Send a test' }, SLOW);

beforeEach(() => {
  vi.clearAllMocks();
  userCtx.user = { user_id: 'u1', full_name: 'Asha Rao', phone_extension: '+91', phone_number: '9876500001' };
});

describe('a test of the message, from its own step', () => {
  const template = makeAisensyTemplate({ cta_buttons: [OUR_BUTTON], buttons: ['Book now'] });
  const answers = (template_params: string[], ...more: MockedResponse[]): MockedResponse[] => [
    whatsappCampaignMock(makeWhatsappSource({}, { template_params, buttons: [{ index: 0, value: '', url: 'https://duncit.com/book' }] })),
    campaignListsMock(),
    campaignSettingsMock(),
    aisensyCatalogueMock({ templates: [template] }),
    trackedBaseMock(),
    messageSetupMock(),
    ratesMock(),
    audienceCheckMock(makeAudienceCheck({ total: 600, reachable: 600, skips: [] })),
    estimateMock(makeEstimate(), ofMany),
    ...more,
  ];
  const open = async (mocks: MockedResponse[]) => {
    renderCampaigns(<WhatsappWizardPage />, { mocks, entry: '/campaigns/whatsapp/c1/edit?step=message', path: '/campaigns/whatsapp/:id/edit' });
    // The rows its template asks for are there once AiSensy has answered.
    await box('Page “Book now” opens');
    await settled();
    press('Send a test');
  };

  it('goes to whoever asks as it is written, says what it costs first, and starts nothing', async () => {
    const sent = vi.fn();
    const priced = vi.fn();
    const saved = vi.fn();
    const asked = [estimateMock(one(), { ...ofOne, onRequest: priced }), sendTestMock(true, { onRequest: sent }), saveWhatsappCampaignMock(undefined, { onRequest: saved })];
    await open(answers(['{{first_name}}', 'https://duncit.com/diwali'], ...asked));
    const form = await dialog();
    expect(form).toHaveTextContent('It goes out as written, with sample names. Nothing is tracked and the campaign does not start.');
    await waitFor(() => expect(within(form).getByTestId('test-cost')).toHaveTextContent('It is a real WhatsApp message, paid for from the AiSensy wallet. It costs ₹1.09, or ₹1.29 with tax.'), SLOW);
    expect(priced).toHaveBeenCalledWith({ wa_campaign_name: 'diwali_offer', messages: 1 });
    expect(screen.queryByTestId('test-short')).not.toBeInTheDocument();
    expect(await box(/^Name/)).toHaveValue('Asha Rao');
    expect(await box(/Country code/)).toHaveValue('+91');
    expect(await box(/WhatsApp number/)).toHaveValue('9876500001');

    press('Send test');
    await waitFor(() => expect(toasts.notifySuccess).toHaveBeenCalledWith('Test sent to +919876500001.'), SLOW);
    expect(sent).toHaveBeenCalledWith({
      input: {
        wa_campaign_name: 'diwali_offer',
        template_params: ['{{first_name}}', 'https://duncit.com/diwali'],
        media: null,
        buttons: [{ index: 0, value: '', url: 'https://duncit.com/book' }],
        to: { name: 'Asha Rao', extension: '91', number: '9876500001' },
      },
    });
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument(), SLOW);
    expect(saved).not.toHaveBeenCalled();
    expect(screen.getByTestId('campaign-step-message')).toBeInTheDocument();
  });

  it('is of what is written now, and waits until that can be sent', async () => {
    const sent = vi.fn();
    await open(answers(['{{first_name}}'], estimateMock(one(), ofOne), sendTestMock(true, { onRequest: sent })));
    expect(await screen.findByText('Fill this in — WhatsApp renders a blank where it goes')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    type(await box('Value {{2}}'), 'tonight');
    press('Send a test');
    await dialog();
    press('Send test');
    await waitFor(() => expect(sent).toHaveBeenCalled(), SLOW);
    expect((sent.mock.calls[0][0] as { input: object }).input).toMatchObject({ template_params: ['{{first_name}}', 'tonight'] });
  });
});

describe('who a test goes to', () => {
  const message: WhatsappMessageInput = { wa_campaign_name: 'diwali_offer', template_params: ['Hi'], media: null, buttons: [] };
  const onClose = vi.fn();
  const renderDialog = (...mocks: MockedResponse[]) => renderCampaigns(<SendTestDialog message={message} onClose={onClose} />, { mocks: [ratesMock(), ...mocks] });
  const cost = () => screen.getByTestId('test-cost');

  it('is asked for where the account has no number, and refused when WhatsApp could not write to it', async () => {
    userCtx.user = null;
    const sent = vi.fn();
    renderDialog(estimateMock(one()), sendTestMock(true, { onRequest: sent }));
    expect(await box(/^Name/)).toHaveValue('');
    press('Send test');
    expect(await screen.findByText('Type a name')).toBeInTheDocument();
    expect(screen.getByText('Type a WhatsApp number')).toBeInTheDocument();
    type(await box(/^Name/), 'Ravi');
    type(await box(/WhatsApp number/), '12345');
    expect(await screen.findByText('WhatsApp cannot write to this number. Check it and its country code.')).toBeInTheDocument();
    type(await box(/Country code/), 'IN');
    expect(await screen.findByText('Type a country code, such as 91')).toBeInTheDocument();
    expect(sent).not.toHaveBeenCalled();

    type(await box(/Country code/), '+91');
    type(await box(/WhatsApp number/), '98765 00002');
    press('Send test');
    await waitFor(() => expect(sent).toHaveBeenCalledWith({ input: { ...message, to: { name: 'Ravi', extension: '91', number: '9876500002' } } }), SLOW);
    expect(toasts.notifySuccess).toHaveBeenCalledWith('Test sent to +919876500002.');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('can see it as somebody with no name gets it, where it has a fallback for them', async () => {
    const sent = vi.fn();
    const named = { ...message, template_params: ['Hi {{first_name|there}}'] };
    renderCampaigns(<SendTestDialog message={named} onClose={onClose} />, { mocks: [ratesMock(), estimateMock(one()), sendTestMock(true, { onRequest: sent })] });
    const asUnnamed = screen.getByRole('switch', { name: 'Send it as somebody with no name gets it' });
    expect(asUnnamed).not.toBeChecked();
    fireEvent.click(asUnnamed);
    press('Send test');
    await waitFor(() => expect(sent).toHaveBeenCalledWith({ input: { ...named, to: { name: 'Asha Rao', extension: '91', number: '9876500001' }, as_unnamed: true } }), SLOW);
  });

  it('is offered no such look at a message that has none', () => {
    renderDialog(estimateMock(one()));
    expect(screen.queryByRole('switch')).not.toBeInTheDocument();
  });

  it('hears what the server says when it refuses, and can be tried again or left', async () => {
    renderDialog(estimateMock(one()), sendTestMock(true, { failWith: 'Meta has not approved its template. It is PENDING.' }));
    press('Send test');
    expect(await screen.findByText('Meta has not approved its template. It is PENDING.')).toBeInTheDocument();
    expect(toasts.notifySuccess).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
    press('Cancel');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('is told nothing was sent when nothing was', async () => {
    const sent = vi.fn();
    renderDialog(estimateMock(one()), sendTestMock(false, { onRequest: sent }));
    press('Send test');
    await waitFor(() => expect(sent).toHaveBeenCalled(), SLOW);
    await settled();
    expect(toasts.notifySuccess).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('can be left with Escape, but not while it is going out', async () => {
    renderDialog(estimateMock(one()), sendTestMock(true, { delay: 400 }));
    fireEvent.keyDown(await dialog(), { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
    onClose.mockClear();
    press('Send test');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled());
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(onClose).not.toHaveBeenCalled();
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1), SLOW);
  });

  it.each<[string, Partial<WhatsappEstimate>, string]>([
    ['without tax', { tax: 0, tax_percent: 0, total: 1.09 }, 'It costs ₹1.09.'],
    ['nothing', { rate: 0, subtotal: 0, tax: 0, total: 0 }, 'The rate for this kind of message is 0 in Campaign Settings.'],
    ['nobody knows what', { category: '' }, 'AiSensy did not say what kind of message this is, so its cost is not known.'],
  ])('is told that it costs %s', async (_name, over, text) => {
    renderDialog(estimateMock(one(over)));
    expect(cost()).toHaveTextContent('It is a real WhatsApp message, paid for from the AiSensy wallet. Working out what it costs.');
    await waitFor(() => expect(cost()).toHaveTextContent(`It is a real WhatsApp message, paid for from the AiSensy wallet. ${text}`), SLOW);
  });

  it('is told when what it costs could not be worked out', async () => {
    renderDialog(estimateMock(one(), { failWith: 'Away' }));
    await waitFor(() => expect(cost()).toHaveTextContent('The cost could not be worked out.'), SLOW);
  });

  it('is told when the wallet cannot pay even for one', async () => {
    renderDialog(estimateMock(one({ wallet: makeWallet({ balance: 0.5 }), enough: false, balance_after: -0.79 })));
    const short = await screen.findByTestId('test-short', undefined, SLOW);
    expect(short).toHaveTextContent('The wallet has ₹0.50 and this costs about ₹1.29. That is ₹0.79 short. AiSensy refuses the messages it cannot charge for.');
  });
});
