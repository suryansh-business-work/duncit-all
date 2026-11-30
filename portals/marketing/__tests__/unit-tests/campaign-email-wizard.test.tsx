import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { renderCampaigns, settled, whereabouts } from '../campaign-testkit';
import {
  audienceCheckMock,
  campaignListsMock,
  campaignSettingsMock,
  emailCampaignMock,
  emailVariablesMock,
  launchCampaignMock,
  makeAudienceCheck,
  makeCampaign,
  makeCampaignSettings,
  makeEmailSource,
  previewEmailMock,
  saveEmailCampaignMock,
} from '../mocks';

// Monaco and Tiptap draw into a real browser; a box that holds what was typed is what the form sees of either.
vi.mock('@monaco-editor/react', () => ({
  default: ({ value, onChange }: { value: string; onChange: (next?: string) => void }) => <textarea aria-label="mjml" value={value} onChange={(event) => onChange(event.target.value)} />,
}));
vi.mock('@duncit/rich-text', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/rich-text')>()),
  DuncitRichTextInput: ({ value, onChange, ariaLabel }: { value: string; onChange: (html: string, text: string) => void; ariaLabel: string }) => (
    <textarea aria-label={ariaLabel} value={value} onChange={(event) => onChange(event.target.value, '')} />
  ),
}));
const toasts = vi.hoisted(() => ({ notifyError: vi.fn(), notifySuccess: vi.fn() }));
vi.mock('@duncit/dialogs', async (importOriginal) => ({ ...(await importOriginal<typeof import('@duncit/dialogs')>()), ...toasts }));

import EmailWizardPage from '../../src/pages/campaigns/email/EmailWizardPage';
import { SAVE_EMAIL_CAMPAIGN } from '../../src/pages/campaigns/email/queries';

const SLOW = { timeout: 5_000 };
const MJML = '<mjml><mj-body><mj-text>Hello</mj-text></mj-body></mjml>';

const everybody = makeAudienceCheck({ total: 600, reachable: 600, skips: [] });
const base = (check = everybody): MockedResponse[] => [campaignListsMock(), campaignSettingsMock(), emailVariablesMock(), previewEmailMock(), audienceCheckMock(check)];

const renderNew = (mocks: MockedResponse[] = base(), entry = '/campaigns/email/new') => renderCampaigns(<EmailWizardPage />, { mocks, entry, path: '/campaigns/email/new' });
const renderEdit = (mocks: MockedResponse[], step = 'review') =>
  renderCampaigns(<EmailWizardPage />, { mocks, entry: `/campaigns/email/c1/edit?step=${step}`, path: '/campaigns/email/:id/edit' });

const onStep = (step: string) => screen.findByTestId(`campaign-step-${step}`, undefined, SLOW);
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const type = (name: RegExp | string, value: string) => fireEvent.change(screen.getByRole('textbox', { name }), { target: { value } });

const pickEverybody = async () => {
  fireEvent.mouseDown(screen.getByRole('combobox', { name: /^Audience/ }));
  fireEvent.click(await screen.findByRole('option', { name: 'Every active Duncit account' }));
  await screen.findByTestId('check-sentence', undefined, SLOW);
};

/** From a blank wizard to its content. */
const toContent = async () => {
  await pickEverybody();
  press('Next');
  await onStep('details');
  type(/Campaign name/, 'Diwali offer');
  type('Description', 'Early booking');
  press('Next');
  await onStep('content');
};

/** From there to the last look, with an email that can be sent. */
const toReview = async () => {
  await toContent();
  type(/^Subject/, 'Hi {{first_name|there}}');
  type('mjml', MJML);
  press('Next');
  await onStep('review');
};

beforeEach(() => {
  vi.clearAllMocks();
});

describe('a new email campaign', () => {
  it('goes from an audience to a name to an email to a last look, and out', async () => {
    const saved = vi.fn();
    const launched = vi.fn();
    renderNew([...base(), saveEmailCampaignMock(makeCampaign({ id: 'c7', state: 'DRAFT' }), { onRequest: saved }), launchCampaignMock(undefined, { onRequest: launched })]);
    await toReview();

    const rows = screen.getByTestId('review-rows');
    expect(rows).toHaveTextContent('Campaign nameDiwali offer');
    expect(rows).toHaveTextContent('DescriptionEarly booking');
    expect(rows).toHaveTextContent('AudienceEvery active Duncit account');
    expect(rows).toHaveTextContent('Leave out these lists—');
    expect(rows).toHaveTextContent('SubjectHi {{first_name|there}}');
    expect(rows).toHaveTextContent('Written asMJML code');
    const estimates = screen.getByTestId('review-estimates');
    expect(estimates).toHaveTextContent('600People who get it');
    expect(estimates).toHaveTextContent('0Left out');
    expect(estimates).toHaveTextContent('About 5 minutesTime to send');

    press('Send now');
    const dialog = await screen.findByRole('dialog', { name: 'Send to 600 people?' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Send now' }));
    await waitFor(() => expect(whereabouts()).toBe('/campaigns/email/c7'));
    expect(saved).toHaveBeenCalledWith({
      input: {
        name: 'Diwali offer',
        description: 'Early booking',
        audience: { kind: 'ALL_USERS', exclude_list_ids: [] },
        subject: 'Hi {{first_name|there}}',
        preheader: '',
        reply_to: '',
        body_mode: 'MJML',
        body: MJML,
        ignore_quiet: false,
        schedule: { when: 'DRAFT' },
      },
    });
    expect(launched).toHaveBeenCalledWith({ channel: 'EMAIL', id: 'c7', schedule: { when: 'NOW' } });
  });

  it('cannot leave the audience before one is picked', async () => {
    renderNew();
    press('Next');
    expect(await screen.findByText('Pick an audience')).toBeInTheDocument();
    expect(await onStep('audience')).toBeInTheDocument();
  });

  it('cannot leave the audience before the left out are agreed to', async () => {
    renderNew(base(makeAudienceCheck()));
    await pickEverybody();
    press('Next');
    expect(await screen.findByTestId('audience-problem')).toHaveTextContent('Tick the box');
    fireEvent.click(screen.getByRole('checkbox', { name: 'Continue with 912 and leave out the rest' }));
    press('Next');
    expect(await onStep('details')).toBeInTheDocument();
  });

  it('needs a name of at least three characters', async () => {
    renderNew();
    await pickEverybody();
    press('Next');
    await onStep('details');
    type(/Campaign name/, 'ab');
    press('Next');
    expect(await screen.findByText('Use at least 3 characters')).toBeInTheDocument();
    expect(await onStep('details')).toBeInTheDocument();
  });

  it('needs a subject, a body, and an address replies can go to', async () => {
    renderNew();
    await toContent();
    type('mjml', 'just words');
    type('Reply-to', 'nobody');
    press('Next');
    expect(await screen.findByText('Use at least 3 characters')).toBeInTheDocument();
    expect(screen.getByText('Write MJML with an <mjml> root element')).toBeInTheDocument();
    expect(screen.getByText('Enter a valid email address')).toBeInTheDocument();
    expect(await onStep('content')).toBeInTheDocument();
  });

  it('says what is wrong with the MJML when it is checked, before Next is pressed', async () => {
    renderNew();
    await toContent();
    type('mjml', 'just words');
    press('Verify');
    expect(await screen.findByText('Write MJML with an <mjml> root element')).toBeInTheDocument();
    // Only the body was checked: nothing is said of a subject nobody has written yet.
    expect(screen.queryByText('Use at least 3 characters')).not.toBeInTheDocument();
    type('mjml', MJML);
    press('Verify');
    await waitFor(() => expect(screen.queryByText('Write MJML with an <mjml> root element')).not.toBeInTheDocument());
  });

  it('can be kept half written, as long as it is called something and is for somebody', async () => {
    const saved = vi.fn();
    const launched = vi.fn();
    renderNew([...base(), saveEmailCampaignMock(makeCampaign({ id: 'c7', state: 'DRAFT' }), { onRequest: saved }), launchCampaignMock(undefined, { onRequest: launched })]);
    await toContent();
    press('Save as draft');
    await waitFor(() => expect(toasts.notifySuccess).toHaveBeenCalledWith('Draft saved.'));
    await waitFor(() => expect(whereabouts()).toBe('/campaigns/email/c7'));
    expect((saved.mock.calls[0][0] as { input: { subject: string } }).input.subject).toBe('');
    expect(launched).not.toHaveBeenCalled();
  });

  it('can be kept from the last look as well', async () => {
    renderNew([...base(), saveEmailCampaignMock()]);
    await toReview();
    fireEvent.click(screen.getByRole('radio', { name: 'Save as draft' }));
    press('Save as draft');
    await waitFor(() => expect(toasts.notifySuccess).toHaveBeenCalledWith('Draft saved.'));
  });

  it('says why it could not be saved, and the next try saves over the same draft', async () => {
    const saved = vi.fn();
    renderNew([
      ...base(),
      saveEmailCampaignMock(makeCampaign({ id: 'c7', state: 'DRAFT' }), { onRequest: saved }),
      launchCampaignMock(undefined, { failWith: 'Write a subject of at least 3 characters', times: 1 }),
      launchCampaignMock(),
    ]);
    await toReview();
    const send = async () => {
      press('Send now');
      fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Send now' }));
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    };
    await send();
    expect(await screen.findByText('Write a subject of at least 3 characters')).toBeInTheDocument();
    await send();
    await waitFor(() => expect(whereabouts()).toBe('/campaigns/email/c7'));
    const ids = saved.mock.calls.map(([variables]) => (variables as { input: { id?: string } }).input.id);
    expect(ids[0]).toBeUndefined();
    expect(ids.at(-1)).toBe('c7');
  });

  it.each([
    ['MJML code', 'mjml', MJML],
    ['Simple text', 'Email body', 'Hello there'],
  ])('says what the server refuses of a body in the editor it was written in: %s', async (editor, field, body) => {
    renderNew([...base(), saveEmailCampaignMock(undefined, { failWith: 'The template cannot be read', failOn: 'body' })]);
    await toContent();
    press(editor);
    type(field, body);
    press('Save as draft');
    await waitFor(() => expect(screen.getAllByText('The template cannot be read')).toHaveLength(2));
    expect(screen.getByRole('textbox', { name: field })).toHaveValue(body);
    expect(await onStep('content')).toBeInTheDocument();
  });

  it('opens the step the server refuses something on', async () => {
    renderNew([...base(), saveEmailCampaignMock(), launchCampaignMock(undefined, { failWith: 'Write a subject of at least 3 characters', failOn: 'subject' })]);
    await toReview();
    press('Send now');
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Send now' }));
    expect(await onStep('content')).toBeInTheDocument();
    expect(await screen.findByRole('textbox', { name: /^Subject/ })).toHaveAccessibleDescription('Write a subject of at least 3 characters');
  });

  it('says so when the server answers nothing', async () => {
    renderNew([...base(), { request: { query: SAVE_EMAIL_CAMPAIGN, variables: () => true }, result: { data: null } }]);
    await toContent();
    press('Save as draft');
    expect(await screen.findByText('The campaign could not be saved.')).toBeInTheDocument();
  });

  it('asks before what was written is thrown away', async () => {
    renderNew();
    await toContent();
    press('Back to the campaigns');
    expect(await screen.findByRole('dialog', { name: 'Leave without saving?' })).toBeInTheDocument();
  });

  it('names the last button after what it will do', async () => {
    renderNew();
    await toReview();
    fireEvent.click(screen.getByRole('radio', { name: 'Schedule' }));
    expect(screen.getByRole('button', { name: 'Schedule' })).toBeInTheDocument();
    press('Schedule');
    expect(await screen.findByText('Pick a date and time')).toBeInTheDocument();
  });
});

describe('a stored email campaign', () => {
  it('opens as it was written, on the step asked for', async () => {
    renderEdit([...base(), emailCampaignMock()], 'content');
    expect(await screen.findByRole('heading', { name: 'Edit Diwali offer' })).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: /^Subject/ })).toHaveValue('Hi {{first_name|there}}');
    expect(screen.getByRole('textbox', { name: 'Preheader' })).toHaveValue('Book early');
    expect(screen.getByRole('textbox', { name: 'mjml' })).toHaveValue('<mjml><mj-body><mj-text>Diwali</mj-text></mj-body></mjml>');
  });

  it('is checked again before it goes, and sent back to its audience when the left out were not agreed to', async () => {
    const asked = vi.fn();
    renderEdit([...base(makeAudienceCheck()).slice(0, -1), audienceCheckMock(undefined, { onRequest: asked }), emailCampaignMock()]);
    await onStep('review');
    expect(await screen.findByText('Goa weekenders')).toBeInTheDocument();
    await waitFor(() => expect(asked).toHaveBeenCalledWith({ channel: 'EMAIL', audience: { kind: 'LIST', list_id: 'l1', exclude_list_ids: ['l2'] }, campaign_id: 'c1' }), SLOW);
    await waitFor(() => expect(screen.getByTestId('review-estimates')).toHaveTextContent('912People who get it'), SLOW);
    expect(screen.getByTestId('review-rows')).toHaveTextContent('AudiencePune regulars');
    expect(screen.getByTestId('review-rows')).toHaveTextContent('Reply-tohello@duncit.com');
    press('Send now');
    expect(await onStep('audience')).toBeInTheDocument();
    expect(await screen.findByTestId('audience-problem')).toHaveTextContent('Tick the box');
  });

  it('saves over itself', async () => {
    const saved = vi.fn();
    renderEdit([...base(), emailCampaignMock(), saveEmailCampaignMock(undefined, { onRequest: saved })], 'content');
    await screen.findByRole('heading', { name: 'Edit Diwali offer' });
    press('Save as draft');
    await waitFor(() => expect(saved).toHaveBeenCalled());
    expect((saved.mock.calls[0][0] as { input: { id: string } }).input.id).toBe('c1');
  });

  it('cannot be kept without an audience and a name', async () => {
    const saved = vi.fn();
    renderEdit([...base(), emailCampaignMock(makeEmailSource({ name: 'ab' }, { audience: { kind: 'NUMBERS', list_id: null, exclude_list_ids: [] } })), saveEmailCampaignMock(undefined, { onRequest: saved })], 'content');
    await screen.findByRole('heading', { name: 'Edit ab' });
    press('Save as draft');
    expect(await screen.findByText('A draft needs an audience and a name.')).toBeInTheDocument();
    expect(saved).not.toHaveBeenCalled();
  });

  it('says what it can of an audience whose list is gone', async () => {
    renderEdit([...base(), emailCampaignMock(makeEmailSource({}, { audience: { kind: 'LIST', list_id: 'gone', exclude_list_ids: [] } }))]);
    await onStep('review');
    await settled();
    expect(screen.getByTestId('review-rows')).toHaveTextContent('Audience—');
  });

  it('shows none picked when it was for something this wizard does not offer', async () => {
    renderEdit([...base(), emailCampaignMock(makeEmailSource({}, { audience: { kind: 'PEOPLE', list_id: null, exclude_list_ids: [] }, reply_to: '', preheader: '' }))]);
    await onStep('review');
    expect(screen.getByTestId('review-rows')).toHaveTextContent('Audience—');
    expect(screen.getByTestId('review-estimates')).toHaveTextContent('0People who get it');
  });

  it('keeps the time it was booked for', async () => {
    renderEdit([...base(), emailCampaignMock(makeEmailSource({ state: 'SCHEDULED', scheduled_at: '2030-12-12T04:30:00.000Z' }))]);
    await onStep('review');
    expect(screen.getByRole('radio', { name: 'Schedule' })).toBeChecked();
  });

  it('replies where the settings say, when it does not say itself', async () => {
    const settings = makeCampaignSettings({ email_reply_to: 'care@duncit.com' });
    renderEdit([campaignListsMock(), campaignSettingsMock(settings), emailVariablesMock(), previewEmailMock(), audienceCheckMock(), emailCampaignMock(makeEmailSource({}, { reply_to: '' }))]);
    await onStep('review');
    await waitFor(() => expect(screen.getByTestId('review-rows')).toHaveTextContent('Reply-tocare@duncit.com'));
  });

  it('cannot be changed once it has started', async () => {
    renderEdit([...base(), emailCampaignMock(makeEmailSource({ state: 'SENDING' }))]);
    await waitFor(() => expect(whereabouts()).toBe('/campaigns/email/c1'));
  });

  it('that cannot be read says so', async () => {
    renderEdit([...base(), emailCampaignMock(undefined, { failWith: 'Campaign not found' })]);
    expect(await screen.findByText('Campaign not found')).toBeInTheDocument();
  });
});

describe('a copy of another campaign', () => {
  it('is a new one, named as a copy and not booked for anything', async () => {
    const saved = vi.fn();
    renderNew(
      [...base(), emailCampaignMock(makeEmailSource({ state: 'SENT', scheduled_at: '2030-12-12T04:30:00.000Z' })), saveEmailCampaignMock(undefined, { onRequest: saved })],
      '/campaigns/email/new?from=c1',
    );
    expect(await screen.findByRole('heading', { name: 'New campaign' })).toBeInTheDocument();
    await screen.findByTestId('check-sentence', undefined, SLOW);
    press('Next');
    await onStep('details');
    expect(whereabouts()).toBe('/campaigns/email/new?from=c1&step=details');
    expect(screen.getByRole('textbox', { name: /Campaign name/ })).toHaveValue('Copy of Diwali offer');
    press('Next');
    await onStep('content');
    press('Save as draft');
    await waitFor(() => expect(saved).toHaveBeenCalled());
    const { input } = saved.mock.calls[0][0] as { input: Record<string, unknown> };
    expect(input).toMatchObject({ name: 'Copy of Diwali offer', audience: { kind: 'LIST', list_id: 'l1', exclude_list_ids: ['l2'] }, ignore_quiet: true });
    expect(input).not.toHaveProperty('id');
  });
});
