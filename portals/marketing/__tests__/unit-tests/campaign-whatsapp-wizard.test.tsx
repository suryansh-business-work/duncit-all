import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { renderCampaigns, settled, whereabouts } from '../campaign-testkit';
import { audienceCheckMock, campaignListsMock, campaignSettingsMock, launchCampaignMock, makeAudienceCheck, makeCampaign, makeCampaignSettings } from '../mocks';
import {
  aisensyCatalogueMock,
  estimateMock,
  makeAisensyTemplate,
  makeEstimate,
  makeLinkButton,
  makeRates,
  makeShortEstimate,
  makeWallet,
  makeWhatsappSource,
  messageSetupMock,
  OUR_BUTTON,
  ratesMock,
  saveWhatsappCampaignMock,
  trackedBaseMock,
  walletMock,
  whatsappCampaignMock,
} from '../mocks/whatsapp-campaigns.mock';

const toasts = vi.hoisted(() => ({ notifyError: vi.fn(), notifySuccess: vi.fn() }));
vi.mock('@duncit/dialogs', async (importOriginal) => ({ ...(await importOriginal<typeof import('@duncit/dialogs')>()), ...toasts }));

import WhatsappWizardPage from '../../src/pages/campaigns/whatsapp/WhatsappWizardPage';

const SLOW = { timeout: 5_000 };

const everybody = makeAudienceCheck({ total: 600, reachable: 600, skips: [] });
/** Whether the audience is asked about with the message's variables. */
const named = (variables: Record<string, unknown>) => Array.isArray(variables.template_params);
/** Whether it is asked about with the people who have no name. */
const includes = (variables: Record<string, unknown>) => variables.include_unnamed === true;

interface Answers {
  checks?: MockedResponse[];
  catalogue?: MockedResponse;
  estimate?: MockedResponse;
  settings?: MockedResponse;
  rates?: MockedResponse;
}

const answers = ({ checks = [audienceCheckMock(everybody)], catalogue = aisensyCatalogueMock(), estimate = estimateMock(), settings = campaignSettingsMock(), rates = ratesMock() }: Answers = {}): MockedResponse[] => [
  campaignListsMock(),
  settings,
  catalogue,
  trackedBaseMock(),
  messageSetupMock(),
  estimate,
  rates,
  ...checks,
];

const renderNew = (mocks: MockedResponse[] = answers(), entry = '/campaigns/whatsapp/new') => renderCampaigns(<WhatsappWizardPage />, { mocks, entry, path: '/campaigns/whatsapp/new' });
const renderEdit = (mocks: MockedResponse[], step = 'review') => renderCampaigns(<WhatsappWizardPage />, { mocks, entry: `/campaigns/whatsapp/c1/edit?step=${step}`, path: '/campaigns/whatsapp/:id/edit' });

const onStep = (step: string) => screen.findByTestId(`campaign-step-${step}`, undefined, SLOW);
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const type = (element: HTMLElement, value: string) => fireEvent.change(element, { target: { value } });
const box = (name: string | RegExp) => screen.findByRole('textbox', { name }, SLOW);

const pickAudience = async (name: RegExp) => {
  fireEvent.mouseDown(screen.getByRole('combobox', { name: /^Audience/ }));
  fireEvent.click(await screen.findByRole('option', { name }));
  await screen.findByTestId('check-sentence', undefined, SLOW);
};
const pickCampaign = async () => {
  fireEvent.mouseDown(screen.getByRole('combobox', { name: /AiSensy campaign/ }));
  fireEvent.click(await screen.findByRole('option', { name: /diwali_offer/ }));
  await screen.findByTestId('template-facts');
};
const named1 = () => box('Value {{1}}');
const named2 = () => box('Value {{2}}');

/** From a blank wizard to its message. */
const toMessage = async (audience = /Every active Duncit account/) => {
  await pickAudience(audience);
  press('Next');
  await onStep('details');
  type(await box(/Campaign name/), 'Diwali offer');
  type(await box('Description'), 'Early booking');
  press('Next');
  await onStep('message');
};

/** With a message that can be sent. */
const write = async () => {
  await pickCampaign();
  type(await named1(), '{{first_name}}');
  type(await named2(), 'https://duncit.com/diwali');
};

/** From there to the last look, priced. */
const toReview = async (audience?: RegExp) => {
  await toMessage(audience);
  await write();
  await waitFor(() => expect(screen.queryByRole('progressbar', { name: 'Checking who can be reached…' })).not.toBeInTheDocument(), SLOW);
  await screen.findByTestId('check-sentence', undefined, SLOW);
  press('Next');
  await onStep('review');
  await waitFor(() => expect(screen.getByTestId('review-estimates')).not.toHaveTextContent('—Total cost'), SLOW);
};

beforeEach(() => {
  vi.clearAllMocks();
});

describe('a new WhatsApp campaign', () => {
  it('goes from an audience to a name to a message to what it costs, and out', async () => {
    const saved = vi.fn();
    const launched = vi.fn();
    const priced = vi.fn();
    const asked = vi.fn();
    renderNew([
      ...answers({ checks: [audienceCheckMock(everybody, { onRequest: asked })], estimate: estimateMock(undefined, { onRequest: priced }) }),
      saveWhatsappCampaignMock(makeCampaign({ id: 'c7', channel: 'WHATSAPP', state: 'DRAFT' }), { onRequest: saved }),
      launchCampaignMock(undefined, { onRequest: launched }),
    ]);
    await toReview();

    // Who it reaches was asked on its own, and again with what the message names.
    expect(asked.mock.calls.map(([variables]) => (variables as { template_params?: string[] }).template_params)).toEqual([undefined, ['{{first_name}}']]);
    expect(priced).toHaveBeenLastCalledWith({ wa_campaign_name: 'diwali_offer', messages: 600 });

    const rows = screen.getByTestId('review-rows');
    expect(rows).toHaveTextContent('Campaign nameDiwali offer');
    expect(rows).toHaveTextContent('AudienceEvery active Duncit account');
    expect(rows).toHaveTextContent('AiSensy campaigndiwali_offer');
    expect(rows).toHaveTextContent('Templatediwali_tpl');
    expect(rows).toHaveTextContent('CategoryMarketing');
    expect(rows).toHaveTextContent('Value {{1}}{{first_name}}');
    expect(rows).toHaveTextContent('Value {{2}}https://duncit.com/diwali');
    expect(rows).toHaveTextContent('People with no nameLeft out');
    expect(rows).not.toHaveTextContent('Send again');
    const estimates = screen.getByTestId('review-estimates');
    expect(estimates).toHaveTextContent('600People who get it');
    expect(estimates).toHaveTextContent('0Left out');
    expect(estimates).toHaveTextContent('About 10 minutesTime to send');
    expect(estimates).toHaveTextContent('₹1.09Cost per message');
    expect(estimates).toHaveTextContent('₹771.72Total cost');
    expect(screen.queryByRole('spinbutton', { name: 'Repeat every (days)' })).not.toBeInTheDocument();
    expect(screen.queryByTestId('skip-reasons')).not.toBeInTheDocument();

    press('Send now');
    const dialog = await screen.findByRole('dialog', { name: 'Send to 600 people?' });
    expect(dialog).toHaveTextContent('“Diwali offer” starts going out now to 600 people. It costs about ₹771.72 from the AiSensy wallet.');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Send now' }));
    await waitFor(() => expect(whereabouts()).toBe('/campaigns/whatsapp/c7'), SLOW);
    expect(saved).toHaveBeenCalledWith({
      input: {
        name: 'Diwali offer',
        description: 'Early booking',
        audience: { kind: 'ALL_USERS', exclude_list_ids: [] },
        wa_campaign_name: 'diwali_offer',
        template_params: ['{{first_name}}', 'https://duncit.com/diwali'],
        media: null,
        buttons: [],
        repeat_every_days: 0,
        include_unnamed: false,
        ignore_quiet: false,
        schedule: { when: 'DRAFT' },
      },
    });
    expect(launched).toHaveBeenCalledWith({ channel: 'WHATSAPP', id: 'c7', schedule: { when: 'NOW' } });
  });

  it('offers every account and the saved lists, and nothing it could not write to', async () => {
    renderNew();
    fireEvent.mouseDown(screen.getByRole('combobox', { name: /^Audience/ }));
    await screen.findByRole('option', { name: /Pune venues/ });
    expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual([
      'Every active Duncit account',
      'Pune regulars1,284 people · Live',
      'Goa weekenders1 person · Fixed',
      'Pune venues60 people · Live, add only',
    ]);
  });

  it('cannot leave the message before it can be sent', async () => {
    renderNew();
    await toMessage();
    press('Next');
    expect(await screen.findByText('Pick an AiSensy campaign')).toBeInTheDocument();
    await pickCampaign();
    press('Next');
    expect(await screen.findAllByText('Fill this in — WhatsApp renders a blank where it goes')).toHaveLength(2);
    type(await named1(), 'Hi {{frist_name}}');
    type(await named2(), 'tonight');
    press('Next');
    expect(await screen.findByText('{{frist_name}} is not a variable. Add one with the button at the end of the box.')).toBeInTheDocument();
    expect(await onStep('message')).toBeInTheDocument();
  });

  it('names whoever has nothing for a variable, and asks for a word on them where it is written', async () => {
    const fewer = makeAudienceCheck({ total: 600, reachable: 580, skips: [{ reason: 'MISSING_VARIABLE', count: 20 }] });
    renderNew(answers({ checks: [audienceCheckMock(everybody, { when: (variables) => !named(variables) }), audienceCheckMock(fewer, { when: named })] }));
    await toMessage();
    expect(screen.queryByTestId('audience-check')).not.toBeInTheDocument();
    await write();
    expect(await screen.findByTestId('skip-MISSING_VARIABLE', undefined, SLOW)).toHaveTextContent('A variable of the message would be empty for them20');
    press('Next');
    expect(await screen.findByTestId('audience-problem')).toHaveTextContent('Tick the box');
    expect(await onStep('message')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Continue with 580 and leave out the rest' }));
    press('Next');
    expect(await onStep('review')).toBeInTheDocument();
    expect(screen.getByTestId('review-estimates')).toHaveTextContent('580People who get it');
    // And they are named once more before it goes.
    expect(screen.getByTestId('skip-MISSING_VARIABLE')).toHaveTextContent('A variable of the message would be empty for them20');
  });

  it('goes to people with no name once that is asked for, and says how many they are from then on', async () => {
    const saved = vi.fn();
    const asked = vi.fn();
    const without = makeAudienceCheck({ total: 950, reachable: 135, skips: [{ reason: 'NO_NAME', count: 815 }], named: 135 });
    const withThem = makeAudienceCheck({ total: 950, reachable: 950, skips: [], named: 135, unnamed: 815 });
    const withFallback = { ...withThem, fallbacks: 815 };
    renderNew([
      ...answers({
        checks: [
          audienceCheckMock(without, { when: (variables) => !includes(variables) }),
          audienceCheckMock(withThem, { when: (variables) => includes(variables) && !named(variables) }),
          audienceCheckMock(withFallback, { when: (variables) => includes(variables) && named(variables), onRequest: asked }),
        ],
      }),
      saveWhatsappCampaignMock(undefined, { onRequest: saved }),
    ]);
    await pickAudience(/Every active Duncit account/);
    expect(screen.getByTestId('whatsapp-reach')).toHaveTextContent('With a name135With no name0');
    const include = screen.getByRole('checkbox', { name: 'Include people with no name' });
    expect(include).toHaveAccessibleDescription(/AiSensy files them under their number/);
    fireEvent.click(include);
    await waitFor(() => expect(screen.getByTestId('whatsapp-reach')).toHaveTextContent('With a name135With no name815'), SLOW);
    expect(screen.getByTestId('whatsapp-reach')).not.toHaveTextContent('fallback');
    expect(screen.queryByTestId('skip-reasons')).not.toBeInTheDocument();
    press('Next');
    await onStep('details');
    type(await box(/Campaign name/), 'Diwali offer');
    press('Next');
    await onStep('message');
    await pickCampaign();
    type(await named1(), '{{first_name|there}}');
    type(await named2(), 'tonight');
    await waitFor(() => expect(screen.getByTestId('whatsapp-reach')).toHaveTextContent('Get a fallback in place of something missing815'), SLOW);
    expect(asked).toHaveBeenCalledWith(expect.objectContaining({ template_params: ['{{first_name|-}}'], include_unnamed: true }));
    press('Next');
    await onStep('review');
    await waitFor(() => expect(screen.getByTestId('review-estimates')).not.toHaveTextContent('—Total cost'), SLOW);
    expect(screen.getByTestId('review-estimates')).toHaveTextContent('815With no name');
    expect(screen.getByTestId('review-rows')).toHaveTextContent('People with no nameIncluded');
    press('Send now');
    const dialog = await screen.findByRole('dialog', { name: 'Send to 950 people?' });
    expect(dialog).toHaveTextContent('815 of them have no name. It costs about ₹771.72 from the AiSensy wallet.');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Send now' }));
    await waitFor(() => expect(saved).toHaveBeenCalled(), SLOW);
    expect((saved.mock.calls[0][0] as { input: object }).input).toMatchObject({ include_unnamed: true, template_params: ['{{first_name|there}}', 'tonight'] });
  });

  it('keeps the word given on whoever is left out when its variables leave out nobody more', async () => {
    renderNew(answers({ checks: [audienceCheckMock()] }));
    await pickAudience(/Pune regulars/);
    fireEvent.click(screen.getByRole('checkbox', { name: 'Continue with 912 and leave out the rest' }));
    press('Next');
    await onStep('details');
    type(await box(/Campaign name/), 'Diwali offer');
    press('Next');
    await onStep('message');
    await write();
    await waitFor(() => expect(screen.getByRole('checkbox', { name: 'Continue with 912 and leave out the rest' })).toBeChecked(), SLOW);
    press('Next');
    expect(await onStep('review')).toBeInTheDocument();
  });

  it('can be kept half written, as long as it is called something and is for somebody', async () => {
    const saved = vi.fn();
    const launched = vi.fn();
    renderNew([...answers(), saveWhatsappCampaignMock(makeCampaign({ id: 'c7', state: 'DRAFT' }), { onRequest: saved }), launchCampaignMock(undefined, { onRequest: launched })]);
    await toMessage();
    await pickCampaign();
    press('Save as draft');
    await waitFor(() => expect(toasts.notifySuccess).toHaveBeenCalledWith('Draft saved.'));
    await waitFor(() => expect(whereabouts()).toBe('/campaigns/whatsapp/c7'));
    expect((saved.mock.calls[0][0] as { input: object }).input).toMatchObject({ wa_campaign_name: 'diwali_offer', template_params: ['', ''] });
    expect(launched).not.toHaveBeenCalled();
  });

  it('is not kept with something typed that the server would refuse', async () => {
    const saved = vi.fn();
    renderNew([...answers(), saveWhatsappCampaignMock(undefined, { onRequest: saved })]);
    await toMessage();
    await pickCampaign();
    type(await named1(), 'Hi {{frist_name}}');
    press('Save as draft');
    expect(await screen.findByText(/\{\{frist_name\}\} is not a variable/)).toBeInTheDocument();
    expect(saved).not.toHaveBeenCalled();
  });

  it('can be kept while AiSensy cannot be read, and not sent', async () => {
    const saved = vi.fn();
    renderNew([...answers({ catalogue: aisensyCatalogueMock({ failWith: 'AiSensy is away' }) }), saveWhatsappCampaignMock(undefined, { onRequest: saved })]);
    await toMessage();
    expect(await screen.findByText('AiSensy is away')).toBeInTheDocument();
    press('Next');
    expect(await screen.findByText('Pick an AiSensy campaign')).toBeInTheDocument();
    press('Save as draft');
    await waitFor(() => expect(saved).toHaveBeenCalled());
  });

  it('gives a button of ours its page, and says which links are tracked', async () => {
    const saved = vi.fn();
    const template = makeAisensyTemplate({ cta_buttons: [OUR_BUTTON], buttons: ['Book now'] });
    renderNew([...answers({ catalogue: aisensyCatalogueMock({ templates: [template] }) }), saveWhatsappCampaignMock(undefined, { onRequest: saved })]);
    await toMessage();
    await write();
    type(await box('Page “Book now” opens'), 'https://duncit.com/book');
    expect(screen.getByTestId('message-links')).toHaveTextContent('https://duncit.com/bookOn the button “Book now”Tracked per person');
    press('Save as draft');
    await waitFor(() => expect(saved).toHaveBeenCalled());
    expect((saved.mock.calls[0][0] as { input: object }).input).toMatchObject({ buttons: [{ index: 0, value: '', url: 'https://duncit.com/book' }] });
  });

  it('repeats for a saved list, every so many days', async () => {
    const saved = vi.fn();
    renderNew([...answers(), saveWhatsappCampaignMock(undefined, { onRequest: saved })]);
    await toReview(/Pune regulars/);
    expect(screen.getByTestId('review-rows')).toHaveTextContent('Send againOnce');
    const every = screen.getByRole('spinbutton', { name: 'Repeat every (days)' });
    type(every, '91');
    press('Send now');
    expect(await screen.findByText('Use a whole number of days from 0 to 90.')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    type(every, '1');
    expect(screen.getByTestId('review-rows')).toHaveTextContent('Send againEvery day');
    type(every, '7');
    expect(screen.getByTestId('review-rows')).toHaveTextContent('Send againEvery 7 days');
    fireEvent.click(screen.getByRole('radio', { name: 'Save as draft' }));
    press('Save as draft');
    await waitFor(() => expect(saved).toHaveBeenCalled());
    expect((saved.mock.calls[0][0] as { input: object }).input).toMatchObject({ audience: { kind: 'LIST', list_id: 'l1' }, repeat_every_days: 7 });
  });
});

describe('what the server refuses', () => {
  const refused = (failOn: string) => saveWhatsappCampaignMock(undefined, { failWith: 'Not like this', failOn });
  const send = async () => {
    press('Send now');
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Send now' }));
    await waitFor(() => expect(screen.getAllByText('Not like this')).toHaveLength(2));
  };

  it('of how often it goes out stays on the last step, under that', async () => {
    renderNew([...answers(), refused('repeat_every_days')]);
    await toReview(/Pune regulars/);
    await send();
    expect(await screen.findByRole('spinbutton', { name: 'Repeat every (days)' })).toHaveAccessibleDescription('Not like this');
  });

  it('of the header file is said on its link, where the message is written', async () => {
    const template = makeAisensyTemplate({ header_format: 'IMAGE', needs_media: true });
    renderEdit([
      ...answers({ catalogue: aisensyCatalogueMock({ templates: [template] }) }),
      whatsappCampaignMock(makeWhatsappSource({}, { media: { url: 'https://cdn.test/own.jpg', filename: '' } })),
      refused('media'),
    ]);
    await onStep('review');
    await waitFor(() => expect(screen.getByTestId('review-estimates')).toHaveTextContent('600People who get it'), SLOW);
    await waitFor(() => expect(screen.getByTestId('review-estimates')).not.toHaveTextContent('—Total cost'), SLOW);
    await send();
    expect(await onStep('message')).toBeInTheDocument();
    expect(await box(/Header media URL/)).toHaveAccessibleDescription('Not like this');
  });
});

describe('what it costs', () => {
  it('is said line by line against the wallet, with where the rates are from', async () => {
    renderNew(answers({ rates: ratesMock(makeRates({ platform_fee_per_msg: 0.1, source: 'AISENSY' })) }));
    await toReview();
    const lines = screen.getByTestId('cost-lines');
    expect(lines).toHaveTextContent('600 messages (Marketing) at ₹1.09 each₹654.00');
    expect(lines).toHaveTextContent('With a fee of ₹0.10 a message.');
    expect(lines).toHaveTextContent('Tax (18%)₹117.72');
    expect(lines).toHaveTextContent('Total cost₹771.72');
    const wallet = screen.getByTestId('wallet-lines');
    expect(wallet).toHaveTextContent('In the wallet (30 Nov 2026 · 11:30)₹5,000.00');
    expect(wallet).toHaveTextContent('Left after this₹4,228.28');
    expect(wallet).toHaveTextContent('People a day1,000');
    expect(screen.getByText('Read from AiSensy’s bills, 28 Nov 2026 · 10:00.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Change the rates (opens in a new tab)' })).toHaveAttribute('href', '/campaigns/settings?selectedtab=whatsapp');
  });

  it('that the wallet cannot pay for is said before anything is pressed, and does not start', async () => {
    const saved = vi.fn();
    renderNew([...answers({ estimate: estimateMock(makeShortEstimate()) }), saveWhatsappCampaignMock(undefined, { onRequest: saved })]);
    await toReview();
    const short = 'The wallet has ₹700.00 and this costs about ₹771.72. That is ₹71.72 short. It cannot start now. Add credit in AiSensy and refresh, or schedule it.';
    expect(screen.getByTestId('wallet-short')).toHaveTextContent(short);
    expect(screen.getAllByText(short)).toHaveLength(1);
    press('Send now');
    await waitFor(() => expect(screen.getAllByText(short)).toHaveLength(2));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(saved).not.toHaveBeenCalled();
    // For later it may still be: there can be credit by then.
    fireEvent.click(screen.getByRole('radio', { name: 'Schedule' }));
    expect(screen.getByTestId('wallet-short')).toHaveTextContent('When its time comes it pauses, unless there is enough by then.');
    fireEvent.click(screen.getByRole('radio', { name: 'Save as draft' }));
    press('Save as draft');
    await waitFor(() => expect(saved).toHaveBeenCalled());
  });

  it('that the wallet cannot pay for is only said where the settings let it start', async () => {
    renderNew(answers({ estimate: estimateMock(makeShortEstimate()), settings: campaignSettingsMock(makeCampaignSettings({ whatsapp_block_low_wallet: false })) }));
    await toReview();
    await waitFor(() => expect(screen.getByTestId('wallet-short')).toHaveTextContent('AiSensy refuses the messages it cannot charge for.'));
    press('Send now');
    expect(await screen.findByRole('dialog', { name: 'Send to 600 people?' })).toBeInTheDocument();
  });

  it('is set against the wallet as it is now when that is asked for', async () => {
    // Short until the wallet is read again, however often the cost is asked for on the way there.
    let topped = false;
    const fresh = vi.fn(() => {
      topped = true;
    });
    renderNew([
      ...answers({ estimate: estimateMock(makeShortEstimate(), { when: () => !topped }) }),
      walletMock(undefined, { onRequest: fresh }),
      estimateMock(makeEstimate({ wallet: makeWallet({ balance: 9_000 }), balance_after: 8_228.28 }), { when: () => topped }),
    ]);
    await toReview();
    expect(screen.getByTestId('wallet-short')).toBeInTheDocument();
    press('Refresh wallet');
    await waitFor(() => expect(screen.getByTestId('wallet-lines')).toHaveTextContent('₹9,000.00'), SLOW);
    expect(fresh).toHaveBeenCalledWith({ fresh: true });
    expect(screen.queryByTestId('wallet-short')).not.toBeInTheDocument();
    press('Send now');
    expect(await screen.findByRole('dialog', { name: 'Send to 600 people?' })).toBeInTheDocument();
  });

  it('says when the wallet could not be read again', async () => {
    renderNew([...answers(), walletMock(undefined, { failWith: 'AiSensy is away' })]);
    await toReview();
    press('Refresh wallet');
    await waitFor(() => expect(toasts.notifyError).toHaveBeenCalledWith('AiSensy is away'));
  });

  it('warns of a number that may not write to so many in a day, and of a wallet that will be low', async () => {
    const wallet = makeWallet({ balance: 1_000, daily_limit: 250, tier: 'TIER_250' });
    renderNew(answers({ estimate: estimateMock(makeEstimate({ wallet, balance_after: 228.28, over_daily_limit: true })) }));
    await toReview();
    expect(screen.getByTestId('over-limit')).toHaveTextContent('The business may write to 250 people in 24 hours, from all its numbers together, and this is 600. WhatsApp refuses the rest.');
    expect(screen.getByText('After this the wallet is at or below ₹500.00.')).toBeInTheDocument();
  });

  it('warns of a wallet that is low already, and of a number WhatsApp thinks little of', async () => {
    const wallet = makeWallet({ balance: 480, low: true, quality: 'RED', daily_limit: null, daily_limit_state: 'UNLIMITED', tier: 'TIER_UNLIMITED' });
    renderNew(answers({ estimate: estimateMock(makeEstimate({ wallet, total: 100, balance_after: 380, tax_percent: 0, tax: 0 })) }));
    await toReview();
    expect(screen.getByText('The wallet is at or below ₹500.00. Add credit in AiSensy.')).toBeInTheDocument();
    expect(screen.getByText('WhatsApp rates this number’s quality as low, and may limit how many people it can write to.')).toBeInTheDocument();
    expect(screen.queryByText('After this the wallet is at or below ₹500.00.')).not.toBeInTheDocument();
    expect(screen.getByTestId('wallet-lines')).toHaveTextContent('People a dayUnlimited');
    expect(screen.getByTestId('cost-lines')).not.toHaveTextContent('Tax');
  });

  it('is not known where AiSensy cannot name the kind of message, and its wallet may not be either', async () => {
    const wallet = makeWallet({ configured: false, error: 'NOT_CONFIGURED', balance: 0, daily_limit: null });
    renderNew(answers({ estimate: estimateMock(makeEstimate({ category: '', rate: 0, subtotal: 0, tax: 0, total: 0, wallet, enough: null, balance_after: null })) }));
    await toMessage();
    await write();
    await screen.findByTestId('check-sentence', undefined, SLOW);
    press('Next');
    await onStep('review');
    expect(await screen.findByText('AiSensy did not say what kind of message this is, so its cost is not known.', undefined, SLOW)).toBeInTheDocument();
    expect(screen.getByText('The wallet cannot be shown: add the AiSensy Project ID and Project API Key in the Tech portal.')).toBeInTheDocument();
    expect(screen.getByTestId('review-estimates')).toHaveTextContent('—Total cost');
    press('Send now');
    expect(await screen.findByRole('dialog', { name: 'Send to 600 people?' })).not.toHaveTextContent('It costs about');
  });

  it('of nothing says that the rate is, and a wallet that cannot be read says why', async () => {
    const wallet = makeWallet({ error: 'HTTP 500', balance: 0 });
    renderNew(answers({ rates: ratesMock(undefined, { failWith: 'No rates' }), estimate: estimateMock(makeEstimate({ category: 'SERVICE', rate: 0, subtotal: 0, tax: 0, total: 0, wallet, enough: null, balance_after: null })) }));
    await toReview();
    expect(screen.getByText('The rate for this kind of message is 0 in Campaign Settings.')).toBeInTheDocument();
    expect(screen.getByText('The wallet could not be read. AiSensy says: HTTP 500')).toBeInTheDocument();
    expect(screen.queryByTestId('wallet-lines')).not.toBeInTheDocument();
  });

  it('says when it could not be worked out', async () => {
    renderNew(answers({ estimate: estimateMock(undefined, { failWith: 'No estimate today' }) }));
    await toMessage();
    await write();
    await screen.findByTestId('check-sentence', undefined, SLOW);
    press('Next');
    await onStep('review');
    expect(await screen.findByText('No estimate today', undefined, SLOW)).toBeInTheDocument();
  });
});

describe('a stored WhatsApp campaign', () => {
  it('opens as it was written, on the step asked for', async () => {
    renderEdit([...answers(), whatsappCampaignMock()], 'message');
    expect(await screen.findByRole('heading', { name: 'Edit Diwali offer' })).toBeInTheDocument();
    expect(await named1()).toHaveValue('{{first_name}}');
    expect(await named2()).toHaveValue('https://duncit.com/diwali');
    await waitFor(() => expect(screen.getByRole('combobox', { name: /AiSensy campaign/ })).toHaveValue('diwali_offer'));
  });

  it('is asked for what its template takes now, before it goes', async () => {
    renderEdit([...answers(), whatsappCampaignMock(makeWhatsappSource({}, { template_params: ['{{first_name}}'] }))]);
    await onStep('review');
    await waitFor(() => expect(screen.getByTestId('review-rows')).toHaveTextContent('Value {{2}}—'), SLOW);
    await waitFor(() => expect(screen.getByTestId('review-estimates')).toHaveTextContent('600People who get it'), SLOW);
    press('Send now');
    expect(await onStep('message')).toBeInTheDocument();
    expect(await screen.findByText('Fill this in — WhatsApp renders a blank where it goes')).toBeInTheDocument();
  });

  it('keeps the header file it was saved with', async () => {
    const template = makeAisensyTemplate({ header_format: 'IMAGE', needs_media: true });
    renderEdit([...answers({ catalogue: aisensyCatalogueMock({ templates: [template] }) }), whatsappCampaignMock(makeWhatsappSource({}, { media: { url: 'https://cdn.test/own.jpg', filename: '' } }))]);
    await onStep('review');
    await settled();
    expect(await screen.findByRole('link', { name: 'https://cdn.test/own.jpg' })).toHaveAttribute('href', 'https://cdn.test/own.jpg');
  });

  it('says what each of its buttons opens, before it goes', async () => {
    const template = makeAisensyTemplate({ cta_buttons: [OUR_BUTTON, makeLinkButton('https://duncit.com/{{4}}', 'See city')], buttons: ['Book now', 'See city'] });
    const buttons = [
      { index: 0, value: '', url: 'https://duncit.com/book' },
      { index: 1, value: '', url: '' },
    ];
    renderEdit([...answers({ catalogue: aisensyCatalogueMock({ templates: [template] }) }), whatsappCampaignMock(makeWhatsappSource({}, { buttons }))]);
    await onStep('review');
    await waitFor(() => expect(screen.getByTestId('review-rows')).toHaveTextContent('Page “Book now” openshttps://duncit.com/book'), SLOW);
    expect(screen.getByTestId('review-rows')).toHaveTextContent('Link value for “See city”—');
  });

  it('names no button of a template nobody could read', async () => {
    const buttons = [{ index: 0, value: '', url: 'https://duncit.com/book' }];
    renderEdit([...answers({ catalogue: aisensyCatalogueMock({ failWith: 'AiSensy is away' }) }), whatsappCampaignMock(makeWhatsappSource({}, { buttons }))]);
    await onStep('review');
    await settled();
    expect(screen.getByTestId('review-rows')).toHaveTextContent('Value {{2}}https://duncit.com/diwali');
    expect(screen.getByTestId('review-rows')).not.toHaveTextContent('https://duncit.com/book');
  });

  it('loses nothing of its buttons when it is kept while AiSensy cannot be read', async () => {
    const saved = vi.fn();
    const buttons = [
      { index: 0, value: '', url: 'https://duncit.com/book' },
      { index: 1, value: 'pune', url: '' },
    ];
    renderEdit([...answers({ catalogue: aisensyCatalogueMock({ failWith: 'AiSensy is away' }) }), whatsappCampaignMock(makeWhatsappSource({}, { buttons })), saveWhatsappCampaignMock(undefined, { onRequest: saved })], 'message');
    expect(await screen.findByText('AiSensy is away', undefined, SLOW)).toBeInTheDocument();
    press('Save as draft');
    await waitFor(() => expect(saved).toHaveBeenCalled());
    expect((saved.mock.calls[0][0] as { input: object }).input).toMatchObject({ wa_campaign_name: 'diwali_offer', template_params: ['{{first_name}}', 'https://duncit.com/diwali'], buttons });
  });

  it('saved for people picked one by one still is, and can be made for somebody else', async () => {
    const saved = vi.fn();
    const asked = vi.fn();
    const people = makeWhatsappSource({}, { audience: { kind: 'PEOPLE', list_id: null, exclude_list_ids: [] }, people: ['u1', 'u2'], template_params: ['Hi', 'tonight'] });
    renderEdit([...answers({ checks: [audienceCheckMock(everybody, { onRequest: asked })] }), whatsappCampaignMock(people), saveWhatsappCampaignMock(undefined, { onRequest: saved })], 'audience');
    await onStep('audience');
    expect(screen.getByRole('combobox', { name: /^Audience/ })).toHaveValue('People picked one by one');
    await screen.findByTestId('check-sentence', undefined, SLOW);
    expect(asked).toHaveBeenCalledWith({ channel: 'WHATSAPP', audience: { kind: 'PEOPLE', people: ['u1', 'u2'], exclude_list_ids: [] }, campaign_id: 'c1' });
    fireEvent.click(screen.getByRole('tab', { name: 'Review' }));
    await onStep('review');
    expect(screen.getByTestId('review-rows')).toHaveTextContent('AudiencePeople picked one by one');
    fireEvent.click(screen.getByRole('radio', { name: 'Save as draft' }));
    press('Save as draft');
    await waitFor(() => expect(saved).toHaveBeenCalled(), SLOW);
    expect((saved.mock.calls[0][0] as { input: object }).input).toMatchObject({ id: 'c1', audience: { kind: 'PEOPLE', people: ['u1', 'u2'], exclude_list_ids: [] } });
  });

  it('saved for typed-in numbers still is', async () => {
    const asked = vi.fn();
    const numbers = [{ name: 'Ravi', extension: '91', number: '9876500001' }];
    renderEdit([...answers({ checks: [audienceCheckMock(everybody, { onRequest: asked })] }), whatsappCampaignMock(makeWhatsappSource({}, { audience: { kind: 'NUMBERS', list_id: null, exclude_list_ids: [] }, numbers }))], 'audience');
    await onStep('audience');
    expect(screen.getByRole('combobox', { name: /^Audience/ })).toHaveValue('Typed-in numbers');
    await waitFor(() => expect(asked).toHaveBeenCalledWith(expect.objectContaining({ audience: { kind: 'NUMBERS', numbers, exclude_list_ids: [] } })), SLOW);
  });

  it('booked again keeps its time, and goes out inside quiet hours when it is told to', async () => {
    const saved = vi.fn();
    const launched = vi.fn();
    renderEdit([
      ...answers({ settings: campaignSettingsMock(makeCampaignSettings({ quiet_enabled: true })) }),
      whatsappCampaignMock(makeWhatsappSource({ state: 'SCHEDULED', scheduled_at: '2030-12-12T04:30:00.000Z' })),
      saveWhatsappCampaignMock(makeCampaign({ id: 'c1', channel: 'WHATSAPP', state: 'DRAFT' }), { onRequest: saved }),
      launchCampaignMock(makeCampaign({ id: 'c1', state: 'SCHEDULED' }), { onRequest: launched }),
    ]);
    await onStep('review');
    await waitFor(() => expect(screen.getByTestId('review-estimates')).toHaveTextContent('600People who get it'), SLOW);
    fireEvent.click(await screen.findByRole('switch', { name: 'Send inside quiet hours too' }));
    press('Schedule');
    const dialog = await screen.findByRole('dialog', undefined, SLOW);
    expect(dialog).toHaveTextContent('600 people');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Schedule' }));
    await waitFor(() => expect(launched).toHaveBeenCalled(), SLOW);
    expect((saved.mock.calls[0][0] as { input: object }).input).toMatchObject({ id: 'c1', ignore_quiet: true, schedule: { when: 'DRAFT' } });
    expect(launched).toHaveBeenCalledWith({ channel: 'WHATSAPP', id: 'c1', schedule: { when: 'LATER', at: '2030-12-12T04:30:00.000Z' } });
  });

  it('keeps the time it was booked for, and its page when it has started', async () => {
    const first = renderEdit([...answers(), whatsappCampaignMock(makeWhatsappSource({ state: 'SCHEDULED', scheduled_at: '2030-12-12T04:30:00.000Z' }))]);
    await onStep('review');
    expect(screen.getByRole('radio', { name: 'Schedule' })).toBeChecked();
    first.unmount();
    renderEdit([...answers(), whatsappCampaignMock(makeWhatsappSource({ state: 'SENDING' }))]);
    await waitFor(() => expect(whereabouts()).toBe('/campaigns/whatsapp/c1'));
  });
});

describe('a copy of another campaign', () => {
  it('is a new one, named as a copy and saying the same', async () => {
    const saved = vi.fn();
    renderNew([...answers(), whatsappCampaignMock(makeWhatsappSource({ state: 'SENT' })), saveWhatsappCampaignMock(undefined, { onRequest: saved })], '/campaigns/whatsapp/new?from=c1');
    expect(await screen.findByRole('heading', { name: 'New campaign' })).toBeInTheDocument();
    await screen.findByTestId('check-sentence', undefined, SLOW);
    press('Next');
    await onStep('details');
    expect(await box(/Campaign name/)).toHaveValue('Copy of Diwali offer');
    press('Next');
    await onStep('message');
    press('Save as draft');
    await waitFor(() => expect(saved).toHaveBeenCalled());
    const { input } = saved.mock.calls[0][0] as { input: Record<string, unknown> };
    expect(input).toMatchObject({ name: 'Copy of Diwali offer', wa_campaign_name: 'diwali_offer', template_params: ['{{first_name}}', 'https://duncit.com/diwali'] });
    expect(input).not.toHaveProperty('id');
  });
});
