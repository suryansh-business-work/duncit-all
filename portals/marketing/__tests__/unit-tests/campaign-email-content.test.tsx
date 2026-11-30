import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { useForm } from 'react-hook-form';
import type { MockedResponse } from '@apollo/client/testing';
import { renderCampaigns, settled } from '../campaign-testkit';
import {
  aiMjmlMock,
  campaignSettingsMock,
  emailCampaignMock,
  emailVariablesMock,
  makeCampaignDetail,
  makeCampaignSettings,
  makeEmailPreview,
  makeEmailSource,
  previewEmailMock,
  sendEmailTestMock,
} from '../mocks';

vi.mock('@monaco-editor/react', () => ({
  default: ({ value, onChange }: { value: string; onChange: (next?: string) => void }) => (
    <>
      <textarea aria-label="mjml" value={value} onChange={(event) => onChange(event.target.value)} />
      <button type="button" onClick={() => onChange(undefined)}>
        empty the editor
      </button>
    </>
  ),
}));
vi.mock('@duncit/rich-text', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/rich-text')>()),
  DuncitRichTextInput: ({ value, onChange, ariaLabel }: { value: string; onChange: (html: string, text: string) => void; ariaLabel: string }) => (
    <textarea aria-label={`rich ${ariaLabel}`} value={value} onChange={(event) => onChange(event.target.value, '')} />
  ),
}));
// The Communications console's canvas has its own suite; here it is whatever it was opened on, and one edit.
vi.mock('../../../communications/src/pages/email-templates-page/MjmlDesignPane', () => ({
  default: ({ value, onChange }: { value: string; onChange: (next: string) => void }) => (
    <button type="button" onClick={() => onChange('<mjml><mj-body>designed</mj-body></mjml>')}>
      {`canvas: ${value}`}
    </button>
  ),
}));
const toasts = vi.hoisted(() => ({ notifyError: vi.fn(), notifySuccess: vi.fn() }));
vi.mock('@duncit/dialogs', async (importOriginal) => ({ ...(await importOriginal<typeof import('@duncit/dialogs')>()), ...toasts }));
const clipboard = vi.hoisted(() => ({ copyToClipboard: vi.fn(async () => true) }));
vi.mock('@duncit/utils', async (importOriginal) => ({ ...(await importOriginal<typeof import('@duncit/utils')>()), ...clipboard }));

import EmailContentPanel from '../../src/pages/campaigns/email/EmailContentPanel';
import EmailContentStep from '../../src/pages/campaigns/email/content/EmailContentStep';
import { blankEmailCampaign, type EmailCampaignValues } from '../../src/pages/campaigns/email/email-campaign-form';

const verified = vi.fn();
const MJML = '<mjml><mj-body><mj-text>Hello</mj-text></mj-body></mjml>';

function Content({ initial }: Readonly<{ initial: Partial<EmailCampaignValues> }>) {
  const { control, getValues, setError } = useForm<EmailCampaignValues>({ defaultValues: { ...blankEmailCampaign((key) => key), mjml: MJML, ...initial } });
  return (
    <>
      <EmailContentStep control={control} onVerify={verified} />
      <button type="button" onClick={() => setError('mjml', { message: 'Not MJML' })}>
        Refuse
      </button>
      <button type="button" onClick={() => verified(getValues())}>
        Read
      </button>
    </>
  );
}

const base = (): MockedResponse[] => [campaignSettingsMock(), emailVariablesMock(), previewEmailMock()];
const renderContent = (initial: Partial<EmailCampaignValues> = {}, mocks = base()) => renderCampaigns(<Content initial={initial} />, { mocks });

const press = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const held = (): EmailCampaignValues => {
  press('Read');
  return verified.mock.calls.at(-1)?.[0] as EmailCampaignValues;
};
const SLOW = { timeout: 4_000 };
const frame = () => screen.getByTitle('View');

beforeEach(() => {
  vi.clearAllMocks();
});

describe('writing the body', () => {
  it('as code can be formatted, verified and written by AI', async () => {
    renderContent({ mjml: '<mjml>\n<mj-body>\n</mj-body>\n</mjml>' }, [...base(), aiMjmlMock({ mjml: '<mjml><mj-body>by AI</mj-body></mjml>' })]);
    press('Format');
    expect(held().mjml.split('\n').slice(0, 2)).toEqual(['<mjml>', '  <mj-body>']);
    press('Verify');
    expect(verified).toHaveBeenCalledWith('mjml');
    press(/Create\/Update with AI/);
    fireEvent.change(await screen.findByRole('textbox', { name: 'Instruction' }), { target: { value: 'Make it festive' } });
    press('Apply');
    await waitFor(() => expect(held().mjml).toBe('<mjml><mj-body>by AI</mj-body></mjml>'));
  });

  it('as code can be emptied', async () => {
    renderContent();
    press('empty the editor');
    expect(held().mjml).toBe('');
    expect(frame().getAttribute('srcdoc')).toContain('The email shows here once you write it.');
    expect(screen.getByRole('button', { name: 'Send a test' })).toBeDisabled();
  });

  it('in the designer edits the same MJML', async () => {
    renderContent();
    press('Design');
    const canvas = await screen.findByRole('button', { name: `canvas: ${MJML}` });
    fireEvent.click(canvas);
    expect(held().mjml).toBe('<mjml><mj-body>designed</mj-body></mjml>');
    press('MJML code');
    expect(screen.getByRole('textbox', { name: 'mjml' })).toHaveValue('<mjml><mj-body>designed</mj-body></mjml>');
  });

  it('as rich text or plain text keeps what the others hold', () => {
    renderContent();
    press('Rich text');
    fireEvent.change(screen.getByRole('textbox', { name: 'rich Email body' }), { target: { value: '<p>Hello</p>' } });
    press('Simple text');
    fireEvent.change(screen.getByRole('textbox', { name: 'Email body' }), { target: { value: 'Hello there' } });
    expect(held()).toMatchObject({ editor: 'TEXT', mjml: MJML, rich: '<p>Hello</p>', text: 'Hello there' });
  });

  it('stays the way it is when its own button is pressed', () => {
    renderContent();
    press('MJML code');
    expect(held().editor).toBe('CODE');
  });

  it('says what is wrong with it', async () => {
    renderContent();
    press('Refuse');
    expect(await screen.findByText('Not MJML')).toHaveAttribute('role', 'alert');
  });
});

describe('the preview', () => {
  it('shows the email as it would be read, a moment behind what is typed', async () => {
    const onRequest = vi.fn();
    renderContent({ subject: 'Hi {{first_name|there}}', preheader: 'Book early' }, [campaignSettingsMock(), emailVariablesMock(), previewEmailMock(undefined, { onRequest })]);
    expect(screen.getByTestId('preview-inbox-line')).toHaveTextContent('Hi {{first_name|there}}Book early');
    await waitFor(() => expect(frame()).toHaveAttribute('srcdoc', '<p>Hello Asha</p>'), SLOW);
    expect(screen.getByTestId('preview-inbox-line')).toHaveTextContent('Hi AshaBook early');
    expect(screen.getByText('12.4 KB')).toBeInTheDocument();
    expect(onRequest).toHaveBeenCalledWith({ input: { subject: 'Hi {{first_name|there}}', preheader: 'Book early', reply_to: '', body_mode: 'MJML', body: MJML } });
    expect(frame()).toHaveAttribute('sandbox', '');
  });

  it('keeps the last one on screen while the next is made', async () => {
    renderContent({}, [campaignSettingsMock(), emailVariablesMock(), previewEmailMock(undefined, { times: 1 }), previewEmailMock(makeEmailPreview({ html: '<p>Second</p>' }), { delay: 200 })]);
    await waitFor(() => expect(frame()).toHaveAttribute('srcdoc', '<p>Hello Asha</p>'), SLOW);
    fireEvent.change(screen.getByRole('textbox', { name: 'mjml' }), { target: { value: `${MJML} ` } });
    expect(screen.getByRole('progressbar', { name: 'Rendering the email' })).toBeInTheDocument();
    expect(frame()).toHaveAttribute('srcdoc', '<p>Hello Asha</p>');
    await waitFor(() => expect(frame()).toHaveAttribute('srcdoc', '<p>Second</p>'), SLOW);
  });

  it('asks nothing of an empty body, and says there is no subject yet', async () => {
    const onRequest = vi.fn();
    renderContent({ mjml: '' }, [campaignSettingsMock(), emailVariablesMock(), previewEmailMock(undefined, { onRequest })]);
    await settled();
    expect(screen.getByTestId('preview-inbox-line')).toHaveTextContent('No subject yetNo preheader');
    expect(frame().getAttribute('srcdoc')).toContain('The email shows here once you write it.');
    expect(onRequest).not.toHaveBeenCalled();
  });

  it('warns of mistakes and of variables nothing fills', async () => {
    renderContent({}, [campaignSettingsMock(), emailVariablesMock(), previewEmailMock(makeEmailPreview({ subject: '', errors: ['mj-foo is not an element'], unknown_variables: ['coupon', 'shop'] }))]);
    expect(await screen.findByText('mj-foo is not an element', undefined, SLOW)).toBeInTheDocument();
    expect(screen.getByTestId('unknown-variables')).toHaveTextContent('{{coupon}}, {{shop}} are not variables we know. They would be sent as they are.');
  });

  it('says when it could not be made', async () => {
    renderContent({}, [campaignSettingsMock(), emailVariablesMock(), previewEmailMock(undefined, { failWith: 'The renderer is away' })]);
    expect(await screen.findByText('The renderer is away', undefined, SLOW)).toBeInTheDocument();
  });

  it('can be seen on a phone', async () => {
    renderContent();
    await settled();
    press('Phone');
    expect(frame()).toHaveStyle({ width: '390px' });
    // The one that is on stays on.
    press('Phone');
    expect(frame()).toHaveStyle({ width: '390px' });
    press('Computer');
    expect(frame()).toHaveStyle({ width: '100%' });
  });
});

describe('the variables', () => {
  it('are copied as they are written, and say how they read', async () => {
    renderContent();
    expect(await screen.findByText('Press one to copy it. Add what to say when it is not known, like this: {{first_name|there}}')).toBeInTheDocument();
    fireEvent.click(await screen.findByRole('button', { name: 'Reads as: Asha' }));
    await waitFor(() => expect(toasts.notifySuccess).toHaveBeenCalledWith('{{first_name}} copied'));
    expect(clipboard.copyToClipboard).toHaveBeenCalledWith('{{first_name}}');
    expect(screen.getByRole('button', { name: '{{app_name}}' })).toBeInTheDocument();
  });

  it('say when the clipboard refuses', async () => {
    clipboard.copyToClipboard.mockResolvedValueOnce(false);
    renderContent();
    fireEvent.click(await screen.findByRole('button', { name: '{{app_name}}' }));
    await waitFor(() => expect(toasts.notifyError).toHaveBeenCalledWith('Could not copy it.'));
  });

  it('say when they cannot be read', async () => {
    renderContent({}, [campaignSettingsMock(), previewEmailMock(), emailVariablesMock([], { failWith: 'No variables today' })]);
    expect(await screen.findByText('No variables today')).toBeInTheDocument();
  });
});

describe('the links', () => {
  it('are tracked and tagged', async () => {
    renderContent();
    expect(await screen.findByText(/Every link is tracked/)).toHaveTextContent('Links to Duncit pages also carry utm_source=email&utm_medium=campaign&utm_campaign=…');
  });

  it('say when the settings leave them untagged', async () => {
    renderContent({}, [campaignSettingsMock(makeCampaignSettings({ utm_enabled: false })), emailVariablesMock(), previewEmailMock()]);
    expect(await screen.findByText(/Link tags are turned off in Campaign Settings/)).toBeInTheDocument();
  });
});

describe('sending a test', () => {
  const open = async () => {
    press('Send a test');
    const dialog = await screen.findByRole('dialog', { name: 'Send a test' });
    return { dialog, to: await within(dialog).findByRole('textbox', { name: /Send to/ }) };
  };

  it('goes to the addresses the settings keep, as it is written now', async () => {
    const onRequest = vi.fn();
    renderContent({ subject: 'Hi', reply_to: 'care@duncit.com' }, [...base(), sendEmailTestMock(2, { onRequest })]);
    await settled();
    const { to } = await open();
    expect(to).toHaveValue('qa@duncit.com');
    fireEvent.change(to, { target: { value: 'qa@duncit.com, asha@example.com' } });
    press('Send test');
    await waitFor(() => expect(toasts.notifySuccess).toHaveBeenCalledWith('Test sent to 2 addresses.'));
    expect(onRequest).toHaveBeenCalledWith({ input: { subject: 'Hi', preheader: '', reply_to: 'care@duncit.com', body_mode: 'MJML', body: MJML }, to: ['qa@duncit.com', 'asha@example.com'] });
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('needs an address that is one', async () => {
    renderContent();
    await settled();
    const { to } = await open();
    fireEvent.change(to, { target: { value: 'nobody' } });
    press('Send test');
    expect(await screen.findByText('nobody is not a valid email address')).toBeInTheDocument();
    expect(toasts.notifySuccess).not.toHaveBeenCalled();
  });

  it('says why it could not go, and stays', async () => {
    renderContent({}, [...base(), sendEmailTestMock(0, { failWith: 'The mailbox refused it' })]);
    await settled();
    await open();
    press('Send test');
    expect(await screen.findByText('The mailbox refused it')).toBeInTheDocument();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('is not needed', async () => {
    renderContent({}, [emailVariablesMock(), previewEmailMock(), campaignSettingsMock(undefined, { failWith: 'No settings' })]);
    await settled();
    const { to } = await open();
    expect(to).toHaveValue('');
    press('Cancel');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });
});

describe('what an email campaign said', () => {
  const renderPanel = (mocks: MockedResponse[]) => renderCampaigns(<EmailContentPanel campaignId="c1" detail={makeCampaignDetail()} />, { mocks });

  it('is its own words, and the email as it went out', async () => {
    renderPanel([emailCampaignMock()]);
    expect(await screen.findByText('Hi {{first_name|there}}')).toBeInTheDocument();
    expect(screen.getByText('hello@duncit.com')).toBeInTheDocument();
    expect(screen.getByText('MJML')).toBeInTheDocument();
    expect(screen.getByTitle('The email as it was sent')).toHaveAttribute('srcdoc', '<p>Diwali</p>');
  });

  it('is how it would read, until it has gone out', async () => {
    const onRequest = vi.fn();
    renderPanel([emailCampaignMock(makeEmailSource({}, { html: '', preheader: '', reply_to: '', body_mode: 'RICH' })), previewEmailMock(undefined, { onRequest })]);
    await waitFor(() => expect(screen.getByTitle('The email as it was sent')).toHaveAttribute('srcdoc', '<p>Hello Asha</p>'));
    expect(onRequest).toHaveBeenCalledWith({ input: { subject: 'Hi {{first_name|there}}', preheader: '', reply_to: '', body_mode: 'RICH', body: '<mjml><mj-body><mj-text>Diwali</mj-text></mj-body></mjml>' } });
    expect(screen.getByText('Rich text')).toBeInTheDocument();
  });

  it('is nothing yet when nothing was written', async () => {
    renderPanel([emailCampaignMock(makeEmailSource({}, { html: '', body: '', subject: '', body_mode: 'TEXT' }))]);
    await waitFor(() => expect(screen.getByTitle('The email as it was sent').getAttribute('srcdoc')).toContain('This email has not been written yet.'));
  });

  it('says when it cannot be shown', async () => {
    renderPanel([emailCampaignMock(makeEmailSource({}, { html: '' })), previewEmailMock(undefined, { failWith: 'The renderer is away' })]);
    expect(await screen.findByText('The renderer is away')).toBeInTheDocument();
  });

  it('says when it cannot be read, and when there is none', async () => {
    const first = renderPanel([emailCampaignMock(undefined, { failWith: 'Campaign not found' })]);
    expect(await screen.findByText('Campaign not found')).toBeInTheDocument();
    first.unmount();
    renderPanel([emailCampaignMock(makeEmailSource({}, null))]);
    expect(await screen.findByText('This email has not been written yet.')).toBeInTheDocument();
  });
});
