import { useMemo } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import type { MockedResponse } from '@apollo/client/testing';
import { useTranslation } from '@duncit/app-settings';
import { renderCampaigns, settled } from '../campaign-testkit';
import { campaignSettingsMock, makeAudienceCheck, makeCampaignSettings } from '../mocks';
import {
  aisensyCatalogueMock,
  createAisensyCampaignMock,
  createAisensyTemplateMock,
  makeAisensyCampaign,
  makeAisensyTemplate,
  makeEstimate,
  makeLinkButton,
  messageSetupMock,
  OUR_BUTTON,
  TRACKED_BASE,
  trackedBaseMock,
} from '../mocks/whatsapp-campaigns.mock';

const toasts = vi.hoisted(() => ({ notifyError: vi.fn(), notifySuccess: vi.fn() }));
vi.mock('@duncit/dialogs', async (importOriginal) => ({ ...(await importOriginal<typeof import('@duncit/dialogs')>()), ...toasts }));
// The picker uploads and browses; here it is the file that was picked.
vi.mock('../../src/components/MediaPickerField', () => ({
  default: ({ buttonLabel, accept, onChange }: { buttonLabel: string; accept: string; onChange: (url: string) => void }) => (
    <button type="button" data-accept={accept} onClick={() => onChange('https://cdn.test/picked.jpg')}>
      {buttonLabel}
    </button>
  ),
}));

// The drawer has a suite of its own; here it is somebody taken out in it.
vi.mock('../../src/pages/campaigns/wizard/audience/people/AudiencePeopleDrawer', () => ({
  default: ({ value, onChange }: { value: AudienceValue; onChange: (next: AudienceValue) => void }) => (
    <button type="button" onClick={() => onChange({ ...value, removed: ['USER:u1'] })}>
      Take Asha out
    </button>
  ),
}));

import { campaignFor, templateFor, useTemplateFields, type AisensyTemplate } from '../../src/pages/campaigns/whatsapp/communications';
import ButtonsField from '../../src/pages/campaigns/whatsapp/message/ButtonsField';
import MessageStep from '../../src/pages/campaigns/whatsapp/message/MessageStep';
import { useAisensy, type Aisensy } from '../../src/pages/campaigns/whatsapp/message/useAisensy';
import type { CampaignAudienceCheck } from '../../src/pages/campaigns/queries';
import type { WhatsappEstimate } from '../../src/pages/campaigns/whatsapp/queries';
import { blankWhatsappCampaign, whatsappCampaignSchema, type WhatsappCampaignValues } from '../../src/pages/campaigns/whatsapp/whatsapp-campaign-form';
import type { AudienceValue } from '../../src/pages/campaigns/wizard/audience/audience';
import type { AudienceGate } from '../../src/pages/campaigns/wizard/audience/useAudienceGate';

const held = vi.fn();
const NEW_BUTTON = { url: '' };

interface HarnessProps {
  initial?: Partial<WhatsappCampaignValues>;
  estimate?: WhatsappEstimate | null;
  gate?: AudienceGate | null;
  check?: CampaignAudienceCheck;
}

/** The step as the wizard holds it: its form, the rows its template asks for, and a way to look at what it holds. */
function Harness({ initial = {}, estimate = null, gate = null, check: answer }: Readonly<HarnessProps>) {
  const { t } = useTranslation();
  const aisensy = useAisensy();
  const { rules } = aisensy;
  const resolver = useMemo(() => zodResolver(whatsappCampaignSchema(t, rules)), [rules, t]);
  const { control, watch, setValue, getValues, trigger } = useForm<WhatsappCampaignValues>({ defaultValues: { ...blankWhatsappCampaign(), ...initial }, resolver, mode: 'onTouched' });
  const values = watch();
  const campaign = campaignFor(values.wa_campaign_name, aisensy.campaigns);
  const template = templateFor(values.wa_campaign_name, aisensy.campaigns, aisensy.templates);
  useTemplateFields({ resetCount: 0, template, campaign, setValue, getValues, savedFor: initial.wa_campaign_name ?? '', newButton: NEW_BUTTON });
  const check = () => trigger(['wa_campaign_name', 'template_params', 'buttons', 'media_url']);
  return (
    <>
      <MessageStep control={control} values={values} setValue={setValue} aisensy={aisensy} campaign={campaign} template={template} estimate={estimate} gate={gate} check={answer} onVerify={check} />
      <button type="button" onClick={() => held(getValues())}>
        Look
      </button>
      <button type="button" onClick={check}>
        Check
      </button>
    </>
  );
}

interface Options extends HarnessProps {
  mocks?: MockedResponse[];
}

const SAVED: Partial<WhatsappCampaignValues> = { wa_campaign_name: 'diwali_offer' };
const answers = (catalogue = aisensyCatalogueMock()): MockedResponse[] => [catalogue, trackedBaseMock(), messageSetupMock(), campaignSettingsMock()];
const renderStep = ({ mocks = answers(), ...props }: Options = {}) => renderCampaigns(<Harness {...props} />, { mocks });

const press = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
/** What the form holds, whatever dialog stands before it. */
const values = (): WhatsappCampaignValues => {
  fireEvent.click(screen.getByRole('button', { name: 'Look', hidden: true }));
  return held.mock.calls.at(-1)?.[0] as WhatsappCampaignValues;
};
const picker = () => screen.getByRole('combobox', { name: /AiSensy campaign/ });
const box = (name: string) => screen.findByRole('textbox', { name });
const value = (n: number) => box(`Value {{${n}}}`);
const type = (element: HTMLElement, text: string) => fireEvent.change(element, { target: { value: text } });
const pick = async (name: RegExp) => {
  fireEvent.mouseDown(picker());
  fireEvent.click(await screen.findByRole('option', { name }));
};
/** With what AiSensy answered on screen. */
const answered = async () => {
  await screen.findByTestId('template-facts');
  await settled();
};
const withTemplate = (over: Partial<AisensyTemplate>, campaign = makeAisensyCampaign()) => answers(aisensyCatalogueMock({ campaigns: [campaign], templates: [makeAisensyTemplate(over)] }));

beforeEach(() => {
  vi.clearAllMocks();
});

describe('the AiSensy campaign a message goes out on', () => {
  it('is one of those AiSensy has: first what can be sent, each with its template, kind and status', async () => {
    const campaigns = [makeAisensyCampaign({ name: 'holi_old', status: 'Paused', template_name: '' }), makeAisensyCampaign()];
    renderStep({ mocks: answers(aisensyCatalogueMock({ campaigns })) });
    await settled();
    fireEvent.mouseDown(picker());
    const list = await screen.findByRole('listbox');
    await within(list).findByRole('option', { name: /diwali_offer/ });
    expect(within(list).getAllByRole('option').map((option) => option.textContent)).toEqual(['diwali_offerdiwali_tpl · MarketingLIVE', 'holi_oldPaused']);
    expect(within(list).getByText('Ready to send')).toBeInTheDocument();
    expect(within(list).getByText('Cannot be sent')).toBeInTheDocument();
    expect(within(list).getByRole('option', { name: /holi_old/ })).toHaveAttribute('aria-disabled', 'true');
  });

  it('brings its template, and what one message on it costs', async () => {
    renderStep({ estimate: makeEstimate() });
    await settled();
    await pick(/diwali_offer/);
    const facts = await screen.findByTestId('template-facts');
    expect(facts).toHaveTextContent('Templatediwali_tpl');
    expect(facts).toHaveTextContent('StatusCampaign: LIVETemplate: APPROVED');
    expect(facts).toHaveTextContent('CategoryMarketing');
    expect(facts).toHaveTextContent('Cost per message₹1.09');
    expect(facts).toHaveTextContent('LanguageEnglish');
    expect(facts).toHaveTextContent('Parameters2');
    expect(values().wa_campaign_name).toBe('diwali_offer');
  });

  it('can be put back to none', async () => {
    renderStep({ initial: SAVED });
    await answered();
    fireEvent.click(screen.getByTitle('Clear'));
    expect(values().wa_campaign_name).toBe('');
    expect(screen.queryByTestId('template-facts')).not.toBeInTheDocument();
  });

  it('has to be picked', async () => {
    renderStep();
    await settled();
    press('Check');
    expect(await screen.findByText('Pick an AiSensy campaign')).toBeInTheDocument();
    expect(screen.getByText('Pick an AiSensy campaign to see its message.')).toBeInTheDocument();
  });

  it('that AiSensy has no more is named, with why it cannot be sent, and what was saved stays', async () => {
    renderStep({ initial: { wa_campaign_name: 'gone_campaign', template_params: [{ value: 'kept' }] } });
    expect(await screen.findByText('AiSensy has no campaign by this name. Pick another, or create it.')).toBeInTheDocument();
    expect(picker()).toHaveValue('gone_campaign');
    expect(screen.getByText('Its template could not be read, so what it asks for is not shown. What is saved stays.')).toBeInTheDocument();
    expect(await value(1)).toHaveValue('kept');
  });

  it('that is not live, or whose template Meta has not approved, says so at once', async () => {
    const first = renderStep({ initial: SAVED, mocks: answers(aisensyCatalogueMock({ campaigns: [makeAisensyCampaign({ status: 'Paused' })] })) });
    expect(await screen.findByText('AiSensy says this campaign is Paused. Only a Live one can be sent.')).toBeInTheDocument();
    first.unmount();
    renderStep({ initial: SAVED, mocks: withTemplate({ status: 'PENDING' }) });
    expect(await screen.findByText('Meta has not approved its template. It is PENDING.')).toBeInTheDocument();
  });

  it('says little of a template AiSensy did not answer with', async () => {
    renderStep({ initial: SAVED, mocks: answers(aisensyCatalogueMock({ campaigns: [makeAisensyCampaign({ template_name: '' })], templates: [] })) });
    const facts = await screen.findByTestId('template-facts');
    expect(facts).toHaveTextContent('Template—');
    expect(facts).toHaveTextContent('CategoryNot known');
    expect(facts).toHaveTextContent('Cost per message—');
    expect(facts).toHaveTextContent('Language—');
    expect(facts).toHaveTextContent('Parameters—');
  });

  it('is waited for while AiSensy has not answered', async () => {
    renderStep({ initial: SAVED, mocks: answers(aisensyCatalogueMock({ delay: 400 })) });
    expect(await screen.findByText('Wait until AiSensy has answered.')).toBeInTheDocument();
    expect(screen.queryByText(/Its template could not be read/)).not.toBeInTheDocument();
    await answered();
    expect(screen.queryByText('Wait until AiSensy has answered.')).not.toBeInTheDocument();
  });

  it('cannot be read where AiSensy refuses, which is said with what it said', async () => {
    renderStep({ initial: SAVED, mocks: answers(aisensyCatalogueMock({ failWith: 'Add the AiSensy Project ID and Project API Key in the Tech portal' })) });
    expect(await screen.findByText('Add the AiSensy Project ID and Project API Key in the Tech portal')).toBeInTheDocument();
    expect(screen.getByText('AiSensy could not be read, so this cannot be sent now. It can be kept as a draft.')).toBeInTheDocument();
    expect(picker()).toHaveValue('diwali_offer');
  });

  it('cannot be read where no key is set up for it', async () => {
    renderStep({ initial: SAVED, mocks: answers(aisensyCatalogueMock({ configured: false, campaigns: [], templates: [] })) });
    expect(await screen.findByText('AiSensy could not be read, so this cannot be sent now. It can be kept as a draft.')).toBeInTheDocument();
    expect(screen.getByText('Project API Key')).toBeInTheDocument();
  });

  it('needs the key messages are sent with', async () => {
    renderStep({ mocks: [aisensyCatalogueMock(), trackedBaseMock(), messageSetupMock({ hasKey: false }), campaignSettingsMock()] });
    expect(await screen.findByText('Add the AiSensy API key in the Tech portal before sending. Drafts can be kept until then.')).toBeInTheDocument();
  });

  it('is there once AiSensy is read again', async () => {
    renderStep({
      mocks: [aisensyCatalogueMock({ times: 1 }), aisensyCatalogueMock({ campaigns: [makeAisensyCampaign(), makeAisensyCampaign({ name: 'made_there' })] }), trackedBaseMock(), messageSetupMock(), campaignSettingsMock()],
    });
    await settled();
    press('Read AiSensy again');
    await settled();
    fireEvent.mouseDown(picker());
    expect(await screen.findByRole('option', { name: /made_there/ })).toBeInTheDocument();
  });

  it('is still what it was when reading it again fails', async () => {
    renderStep({ initial: SAVED, mocks: [aisensyCatalogueMock({ times: 1 }), aisensyCatalogueMock({ failWith: 'AiSensy is away' }), trackedBaseMock(), messageSetupMock(), campaignSettingsMock()] });
    await answered();
    press('Read AiSensy again');
    expect(await screen.findByText('AiSensy is away')).toBeInTheDocument();
    expect(values().wa_campaign_name).toBe('diwali_offer');
  });
});

describe('what fills it', () => {
  it('is laid out by its template, each value in the words it lands in', async () => {
    renderStep({ initial: SAVED });
    await answered();
    expect(await value(1)).toHaveAccessibleDescription('…Hi {{1}}, Diwali is at …');
    expect(await value(2)).toHaveAccessibleDescription('…, Diwali is at {{2}}…');
    expect(values().template_params).toEqual([{ value: '' }, { value: '' }]);
    // Nothing is judged before somebody has been to it.
    expect(screen.queryByText(/Fill this in/)).not.toBeInTheDocument();
    press('Check');
    expect(await screen.findAllByText('Fill this in — WhatsApp renders a blank where it goes')).toHaveLength(2);
  });

  it('can name something about each person, after what is typed or on its own', async () => {
    renderStep({ initial: SAVED });
    await answered();
    press('Add a variable to Value {{1}}');
    const menu = await screen.findByRole('menu');
    expect(within(menu).getAllByRole('menuitem').map((item) => item.textContent)).toEqual(['{{first_name}}The recipient’s first name.', '{{city}}The recipient’s city.']);
    fireEvent.click(within(menu).getByRole('menuitem', { name: /first_name/ }));
    expect(await value(1)).toHaveValue('{{first_name}}');
    await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument());
    type(await value(2), 'Hello ');
    press('Add a variable to Value {{2}}');
    fireEvent.click(await screen.findByRole('menuitem', { name: /city/ }));
    expect(await value(2)).toHaveValue('Hello {{city}}');
  });

  it('can be filled from something the audience has, with how many have it, or typed again', async () => {
    const check = makeAudienceCheck({ reachable: 135, skips: [{ reason: 'MISSING_VARIABLE', count: 813 }], variables: [{ name: 'first_name', count: 135 }] });
    renderStep({ initial: SAVED, check });
    await answered();
    const from = () => screen.getByRole('combobox', { name: 'Value {{1}} is filled from' });
    expect(from()).toHaveTextContent('Text I type');
    fireEvent.mouseDown(from());
    const list = await screen.findByRole('listbox');
    expect(within(list).getAllByRole('option').map((option) => option.textContent)).toEqual(['Text I type', 'First name135 of 948 people have it', 'CityThe recipient’s city.']);
    fireEvent.click(within(list).getByRole('option', { name: /First name/ }));
    expect(await value(1)).toHaveValue('{{first_name}}');
    expect(from()).toHaveTextContent('First name');

    fireEvent.mouseDown(from());
    fireEvent.click(await screen.findByRole('option', { name: 'Text I type' }));
    expect(await value(1)).toHaveValue('');
    expect(screen.queryByRole('textbox', { name: /Fallback for/ })).not.toBeInTheDocument();
  });

  it('says what becomes of whoever has nothing for it, and takes what they read instead', async () => {
    const check = makeAudienceCheck({
      reachable: 947,
      skips: [{ reason: 'MISSING_VARIABLE', count: 1 }],
      variables: [
        { name: 'first_name', count: 135 },
        { name: 'city', count: 948 },
      ],
    });
    renderStep({ initial: SAVED, check });
    await answered();
    type(await value(1), '{{first_name}}');
    type(await value(2), 'in {{city}}');
    const name = await box('Fallback for First name');
    expect(name).toHaveAccessibleDescription('813 people have none and are left out. Type what to say instead.');
    expect(await box('Fallback for City')).toHaveAccessibleDescription('Everybody who can get this has it.');
    type(name, 'there');
    expect(name).toHaveValue('there');
    expect(name).toHaveAccessibleDescription('813 people have none and read this.');
    expect(await value(1)).toHaveValue('{{first_name|there}}');
    expect(screen.getByRole('combobox', { name: 'Value {{1}} is filled from' })).toHaveTextContent('First name');
    // One inside a text is no mapping, and has its fallback all the same.
    type(await box('Fallback for City'), 'your city');
    expect(values().template_params).toEqual([{ value: '{{first_name|there}}' }, { value: 'in {{city|your city}}' }]);
    expect(screen.getByRole('combobox', { name: 'Value {{2}} is filled from' })).toHaveTextContent('Text I type');
  });

  it('asks for a fallback before anybody has counted who needs one', async () => {
    renderStep({ initial: SAVED });
    await answered();
    type(await value(1), '{{first_name}}');
    expect(await box('Fallback for First name')).toHaveAccessibleDescription('What somebody with none reads. Leave it empty to leave them out.');
  });

  it('keeps its menu to itself when nothing is picked from it', async () => {
    renderStep({ initial: SAVED });
    await answered();
    press('Add a variable to Value {{1}}');
    fireEvent.keyDown(await screen.findByRole('menu'), { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument());
    expect(await value(1)).toHaveValue('');
  });

  it('refuses a variable there is not, as it is typed', async () => {
    renderStep({ initial: SAVED });
    await answered();
    const first = await value(1);
    type(first, 'Hi {{frist_name}}');
    fireEvent.blur(first);
    expect(await screen.findByText('{{frist_name}} is not a variable. Add one with the button at the end of the box.')).toBeInTheDocument();
  });

  it('can still be typed when the variables cannot be read', async () => {
    renderStep({ initial: SAVED, mocks: [aisensyCatalogueMock(), trackedBaseMock(), messageSetupMock({ failWith: 'Not for this seat' }), campaignSettingsMock()] });
    await answered();
    expect(await screen.findByText('Not for this seat')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Add a variable/ })).not.toBeInTheDocument();
    type(await value(1), '{{anything}}');
    press('Check');
    await settled();
    expect(screen.queryByText(/is not a variable/)).not.toBeInTheDocument();
  });

  it('is nothing for a template that asks for nothing', async () => {
    renderStep({ initial: SAVED, mocks: withTemplate({ body: 'Happy Diwali', param_count: 0 }) });
    expect(await screen.findByText('This template has nothing to fill in.')).toBeInTheDocument();
    expect(screen.queryByText('Template values')).not.toBeInTheDocument();
  });

  it('takes the picture above the message from a link or from a file', async () => {
    renderStep({ initial: SAVED, mocks: withTemplate({ header_format: 'IMAGE', needs_media: true }) });
    await answered();
    press('Check');
    expect(await screen.findByText('This template sends a header image, video or document — add its public link')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Upload or pick a file' })).toHaveAttribute('data-accept', 'image/*');
    press('Upload or pick a file');
    expect(await box('Header media URL')).toHaveValue('https://cdn.test/picked.jpg');
    await waitFor(() => expect(screen.queryByText(/add its public link/)).not.toBeInTheDocument());
    expect(screen.getByRole('img', { name: 'Image header' })).toHaveAttribute('src', 'https://cdn.test/picked.jpg');
  });

  it('takes a document as a link, with the name it is shown under', async () => {
    renderStep({ initial: SAVED, mocks: withTemplate({ header_format: 'FILE', needs_media: true }) });
    await answered();
    type(await box('File name'), 'offer.pdf');
    expect(screen.queryByRole('button', { name: 'Upload or pick a file' })).not.toBeInTheDocument();
    expect(values().media_filename).toBe('offer.pdf');
  });

  it('starts from what the campaign was made with in AiSensy', async () => {
    renderStep({ initial: SAVED, mocks: withTemplate({}, makeAisensyCampaign({ media_url: 'https://cdn.test/own.jpg' })) });
    await answered();
    expect(await box('Header media URL')).toHaveValue('https://cdn.test/own.jpg');
    expect(screen.getByText(/Prefilled from the asset this campaign was built with/)).toBeInTheDocument();
  });

  it('is a page for a button of ours, and a value for any other', async () => {
    const cta_buttons = [OUR_BUTTON, makeLinkButton('https://duncit.com/{{4}}', 'See city'), makeLinkButton('https://duncit.com/help', 'Help')];
    renderStep({ initial: SAVED, mocks: withTemplate({ cta_buttons, buttons: ['Book now', 'See city', 'Help'] }) });
    await answered();
    const page = await box('Page “Book now” opens');
    expect(page).toHaveAttribute('type', 'url');
    expect(page).toHaveAccessibleDescription('Each person gets their own link to it, so you see who pressed the button and when.');
    const city = await box('Link value for “See city”');
    expect(city).toHaveAccessibleDescription('Goes into https://duncit.com/{{4}}. AiSensy says who pressed a button, not which one.');
    type(page, 'duncit.com');
    type(city, 'pune');
    press('Check');
    expect(await screen.findByText('Type a full link that starts with https://')).toBeInTheDocument();
    type(page, 'https://duncit.com/book');
    expect(values().buttons).toEqual([
      { index: 0, value: '', url: 'https://duncit.com/book' },
      { index: 1, value: 'pune', url: '' },
    ]);
    const links = screen.getByTestId('message-links');
    expect(links).toHaveTextContent('https://duncit.com/bookOn the button “Book now”Tracked per person');
    expect(links).toHaveTextContent('https://duncit.com/puneOn the button “See city”Counted by AiSensy');
    expect(links).toHaveTextContent('https://duncit.com/helpOn the button “Help”Counted by AiSensy');
    const preview = screen.getByTestId('message-preview');
    expect(preview).toHaveTextContent(`Book now${TRACKED_BASE}their-own-code`);
    expect(preview).toHaveTextContent('See cityhttps://duncit.com/pune');
  });

  it('is the page that was saved for a button, while nobody knows where our links start', async () => {
    const initial = { ...SAVED, buttons: [{ index: 0, value: '', url: 'https://duncit.com/book' }] };
    const template = makeAisensyTemplate({ cta_buttons: [OUR_BUTTON, makeLinkButton('https://duncit.com/{{4}}', 'See city')] });
    renderStep({ initial, mocks: [aisensyCatalogueMock({ templates: [template] }), trackedBaseMock('', { failWith: 'Away' }), messageSetupMock(), campaignSettingsMock()] });
    await answered();
    expect(await box('Page “Book now” opens')).toHaveValue('https://duncit.com/book');
    expect(await box('Link value for “See city”')).toHaveValue('');
  });

  it('asks nothing of a button the template before this one had', async () => {
    const aisensy = { rules: { isOurs: () => false } } as unknown as Aisensy;
    function Rows() {
      const { control, watch } = useForm<WhatsappCampaignValues>({ defaultValues: { ...blankWhatsappCampaign(), buttons: [{ index: 0, value: '', url: '' }, { index: 4, value: '', url: '' }] } });
      return <ButtonsField control={control} values={watch()} template={makeAisensyTemplate({ cta_buttons: [makeLinkButton('https://duncit.com/{{1}}')] })} aisensy={aisensy} />;
    }
    renderCampaigns(<Rows />);
    expect(screen.getAllByRole('textbox')).toHaveLength(1);
  });
});

describe('how it arrives', () => {
  it('is drawn as it is typed, with each person’s own link where the links are', async () => {
    renderStep({ initial: SAVED });
    await answered();
    type(await value(1), '{{first_name}}');
    type(await value(2), 'https://duncit.com/diwali');
    const preview = await screen.findByTestId('message-preview');
    expect(preview).toHaveTextContent(`Hi {{first_name}}, Diwali is at ${TRACKED_BASE}their-own-code`);
    expect(preview).toHaveTextContent('Each link in the text is replaced by the reader’s own short link.');
    expect(screen.getByTestId('message-links')).toHaveTextContent('https://duncit.com/diwaliIn the textTracked per person');
  });

  it('can be looked at as somebody with nothing on record gets it, once it has a fallback', async () => {
    renderStep({ initial: SAVED });
    await answered();
    type(await value(1), '{{first_name}}');
    expect(screen.queryByRole('switch', { name: 'Show it with the fallbacks' })).not.toBeInTheDocument();
    type(await value(1), '{{first_name|there}}');
    type(await value(2), '{{city|https://duncit.com/diwali}}');
    fireEvent.click(await screen.findByRole('switch', { name: 'Show it with the fallbacks' }));
    const preview = screen.getByTestId('message-preview');
    expect(preview).toHaveTextContent(`Hi there, Diwali is at ${TRACKED_BASE}their-own-code`);
    expect(screen.getByTestId('message-links')).toHaveTextContent('https://duncit.com/diwaliIn the textTracked per person');
  });

  it('shows the links as they are typed while nobody knows where ours start', async () => {
    renderStep({ initial: SAVED, mocks: [aisensyCatalogueMock(), trackedBaseMock('', { failWith: 'Away' }), messageSetupMock(), campaignSettingsMock()] });
    await answered();
    type(await value(2), 'https://duncit.com/diwali');
    const preview = await screen.findByTestId('message-preview');
    expect(preview).toHaveTextContent('Diwali is at https://duncit.com/diwali');
    expect(preview).not.toHaveTextContent('replaced by the reader’s own');
    expect(screen.queryByText(/give it this dynamic URL/)).not.toBeInTheDocument();
  });
});

describe('its links', () => {
  it('say there are none, how they are tagged, and how to make a button one that says who pressed it', async () => {
    renderStep();
    expect(await screen.findByText('No links yet. One in a value or on a button shows here.')).toBeInTheDocument();
    expect(screen.getByText('Links to Duncit pages also carry utm_source=whatsapp&utm_medium=campaign&utm_campaign=…')).toBeInTheDocument();
    expect(await screen.findByText('To see who pressed a button, give it this dynamic URL when you make its template in AiSensy:')).toBeInTheDocument();
    expect(screen.getByTestId('track-pattern')).toHaveTextContent(`${TRACKED_BASE}{{1}}`);
    expect(screen.getByText('The button then asks for a page here. A template made here has no buttons.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Copy this URL' })).toBeInTheDocument();
  });

  it('say when the settings leave them untagged', async () => {
    renderStep({ mocks: [aisensyCatalogueMock(), trackedBaseMock(), messageSetupMock(), campaignSettingsMock(makeCampaignSettings({ utm_enabled: false }))] });
    expect(await screen.findByText('Link tags are turned off in Campaign Settings.')).toBeInTheDocument();
  });
});

describe('the audience check, once the message names somebody’s own details', () => {
  it('stands under what names them', async () => {
    const gate = { check: makeAudienceCheck(), idle: false, loading: false, agreed: false, agree: vi.fn(), recheck: vi.fn(), problem: null, verify: () => false, error: undefined } as unknown as AudienceGate;
    renderStep({ gate });
    expect(await screen.findByTestId('check-sentence')).toHaveTextContent('912 can get this WhatsApp message.');
  });

  it('takes people out of the audience the message goes to', async () => {
    const asked = { channel: 'WHATSAPP', audience: { kind: 'ALL_USERS', exclude_list_ids: [] } };
    const gate = { asked, check: makeAudienceCheck(), idle: false, loading: false, agreed: false, agree: vi.fn(), recheck: vi.fn(), problem: null, verify: () => false, error: undefined } as unknown as AudienceGate;
    renderStep({ gate, initial: { audience: { kind: 'ALL_USERS', list_id: '', exclude_list_ids: [] } } });
    fireEvent.click(await screen.findByRole('button', { name: 'See the people' }));
    press('Take Asha out');
    expect(values().audience).toEqual({ kind: 'ALL_USERS', list_id: '', exclude_list_ids: [], removed: ['USER:u1'] });
  });

  it('is not there before that', async () => {
    renderStep();
    await settled();
    expect(screen.queryByTestId('audience-check')).not.toBeInTheDocument();
  });
});

describe('an AiSensy campaign made here', () => {
  const makeIt = async (name: string) => {
    press('Create campaign');
    const dialog = await screen.findByRole('dialog', { name: 'Create a campaign' });
    fireEvent.mouseDown(within(dialog).getByRole('combobox', { name: /Approved template/ }));
    fireEvent.click(await screen.findByRole('option', { name: /diwali_tpl/ }));
    type(within(dialog).getByRole('textbox', { name: /Campaign name/ }), name);
    const submit = within(dialog).getByRole('button', { name: 'Create campaign' });
    await waitFor(() => expect(submit).toBeEnabled());
    fireEvent.click(submit);
  };

  it('is picked as soon as AiSensy has made it', async () => {
    const made = [makeAisensyCampaign(), makeAisensyCampaign({ name: 'diwali_again' })];
    const onRequest = vi.fn();
    renderStep({
      mocks: [aisensyCatalogueMock({ times: 1 }), aisensyCatalogueMock({ campaigns: made }), createAisensyCampaignMock('diwali_again', { onRequest }), trackedBaseMock(), messageSetupMock(), campaignSettingsMock()],
    });
    await settled();
    await makeIt('diwali_again');
    await waitFor(() => expect(toasts.notifySuccess).toHaveBeenCalledWith('Campaign created.'));
    expect(onRequest).toHaveBeenCalledWith({ input: { template_name: 'diwali_tpl', campaign_name: 'diwali_again' } });
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await answered();
    expect(picker()).toHaveValue('diwali_again');
  });

  it('that AiSensy refuses is not, and the form stays', async () => {
    renderStep({ mocks: [...answers(), createAisensyCampaignMock('diwali_again', { failWith: 'That name is taken' })] });
    await settled();
    await makeIt('diwali_again');
    await waitFor(() => expect(toasts.notifyError).toHaveBeenCalledWith('That name is taken'));
    expect(screen.getByRole('dialog', { name: 'Create a campaign' })).toBeInTheDocument();
    expect(values().wa_campaign_name).toBe('');
  });
});

describe('a template made here', () => {
  const submitIt = async () => {
    press('Create template');
    const dialog = await screen.findByRole('dialog', { name: 'Submit a WhatsApp template' });
    type(within(dialog).getByRole('textbox', { name: /Template name/ }), 'holi_tpl');
    type(within(dialog).getByRole('textbox', { name: /Language/ }), 'English');
    type(within(dialog).getByRole('textbox', { name: /Message body/ }), 'Happy Holi');
    type(within(dialog).getByRole('textbox', { name: /Sample message/ }), 'Happy Holi');
    const submit = within(dialog).getByRole('button', { name: 'Submit for review' });
    await waitFor(() => expect(submit).toBeEnabled());
    fireEvent.click(submit);
  };
  /** AiSensy as it is now, and with the template as Meta says it is from then on. */
  const reviewed = (status: string) => [
    aisensyCatalogueMock({ times: 1 }),
    aisensyCatalogueMock({ templates: [makeAisensyTemplate(), makeAisensyTemplate({ id: 't2', name: 'holi_tpl', status })] }),
    createAisensyTemplateMock('holi_tpl'),
    trackedBaseMock(),
    messageSetupMock(),
    campaignSettingsMock(),
  ];

  it('waits for Meta, and says that nothing can be sent on it until then', async () => {
    const onRequest = vi.fn();
    renderStep({ mocks: [createAisensyTemplateMock('holi_tpl', { onRequest }), ...reviewed('PENDING')] });
    await settled();
    await submitIt();
    // It is written for a campaign: a marketing template, unless somebody says otherwise.
    await waitFor(() => expect(onRequest).toHaveBeenCalledWith({ input: { name: 'holi_tpl', category: 'MARKETING', language: 'English', type: 'TEXT', body: 'Happy Holi', sample: 'Happy Holi' } }));
    expect(await screen.findByText('“holi_tpl” is with Meta for review. It cannot be sent until Meta approves it. After that, create a campaign for it here.')).toBeInTheDocument();
  });

  it('needs a campaign once Meta approves it, which is made from there', async () => {
    renderStep({ mocks: reviewed('APPROVED') });
    await settled();
    await submitIt();
    const note = await screen.findByText('“holi_tpl” is approved. Create a campaign for it, then pick it above.');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    const alert = note.closest('[role="alert"]') as HTMLElement;
    fireEvent.click(within(alert).getByRole('button', { name: 'Create campaign' }));
    const dialog = await screen.findByRole('dialog', { name: 'Create a campaign' });
    // It is offered first: nothing can send it yet.
    expect(dialog).toHaveTextContent('A send addresses a campaign, never a template');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('that Meta refused has to be submitted again', async () => {
    renderStep({ mocks: reviewed('REJECTED') });
    await settled();
    await submitIt();
    expect(await screen.findByText('Meta did not approve “holi_tpl”. Submit it again under another name.')).toBeInTheDocument();
  });

  it('that AiSensy does not list yet is taken to be with Meta', async () => {
    renderStep({ mocks: [...answers(), createAisensyTemplateMock('holi_tpl')] });
    await settled();
    await submitIt();
    expect(await screen.findByText(/“holi_tpl” is with Meta for review/)).toBeInTheDocument();
  });

  it('that AiSensy refuses is not noted, and the list that cannot be read again changes nothing', async () => {
    renderStep({ mocks: [...answers(), createAisensyTemplateMock('holi_tpl', { failWith: 'Sample message doesn’t match', times: 1 }), createAisensyTemplateMock('holi_tpl')] });
    await settled();
    await submitIt();
    await waitFor(() => expect(toasts.notifyError).toHaveBeenCalledWith('Sample message doesn’t match'));
    expect(screen.queryByText(/is with Meta for review/)).not.toBeInTheDocument();
    await act(async () => undefined);
  });
});
