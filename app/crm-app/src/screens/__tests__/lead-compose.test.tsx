import { act, fireEvent, screen, within } from '@testing-library/react-native';

import { clearComposeDrafts, makeLeadEmailSchema, leadEmailDefaults } from '@/forms/lead-email';
import { CrmAppVerifyEmailDocument } from '@/graphql/emailVerification';
import * as docs from '@/graphql/leadTabs';
import { CrmAppImproveRichTextDocument } from '@/graphql/richText';
import { fallbackT } from '@/i18n/fallback';
import { gqlRequest } from '@/services/graphql.client';
import { useAuthStore } from '@/stores/auth.store';
import { renderWithTheme } from '@/test-utils';
import { EmailComposeModal, type ComposeTarget } from '../lead/tabs/contacts/EmailComposeModal';

jest.mock('crm-telephony', () => ({ CrmTelephony: null }));
jest.mock('@/services/graphql.client', () => ({ gqlRequest: jest.fn() }));

/** The lead email composer: rich text, the template preview, the To badge and unsent drafts. */

const request = gqlRequest as jest.Mock;
const TEMPLATE = {
  template_id: 't1',
  name: 'Venue intro',
  subject: 'Hello {{ venue_name }}',
  target: 'VENUE',
  mjml: '<mj-text>{{ venue_name }}</mj-text>',
  is_active: true,
  variables: [],
  attachments: [],
};

type Handler = (vars: Record<string, unknown>) => unknown;
const serve = (overrides: Map<unknown, Handler> = new Map()) =>
  request.mockImplementation(async (doc: unknown, vars: Record<string, unknown> = {}) => {
    const handler = overrides.get(doc);
    if (handler) return handler(vars);
    if (doc === docs.CrmAppContactEmailStatusesDocument)
      return {
        crmEmailStatuses: [
          { email: 'meera@hall.in', status: 'RISKY', checked_at: null, suggestion: '' },
        ],
      };
    if (doc === docs.CrmAppComposeProvidersDocument)
      return { commsProviderOptions: [{ id: 'p1', name: 'Zoho', is_default: true }] };
    if (doc === docs.CrmAppComposeTemplatesDocument) return { crmEmailTemplates: [TEMPLATE] };
    if (doc === docs.CrmAppComposeRenderDocument)
      return {
        renderCrmEmailTemplate: {
          html: `<p>Dear ${String(JSON.parse(String(vars.vars)).venue_name)}</p>`,
          errors: [],
        },
      };
    if (doc === docs.CrmAppComposeVenueEmailDocument)
      return { emailVenueLeadContact: { ok: true, message: 'Email sent' } };
    throw new Error('unexpected operation');
  });
const callsTo = (doc: unknown) => request.mock.calls.filter(([d]) => d === doc);
const onClose = jest.fn();
const onResult = jest.fn();
const MEERA: ComposeTarget = { displayName: 'Meera', email: 'meera@hall.in' };
const open = async (target: ComposeTarget = MEERA) => {
  const view = renderWithTheme(
    <EmailComposeModal
      kind="VENUE_LEAD"
      id="v1"
      target={target}
      onClose={onClose}
      onResult={onResult}
    />,
  );
  await screen.findByText('Zoho · default');
  return view;
};
const send = () => act(async () => fireEvent.press(screen.getByTestId('compose-send')));
const editor = () => screen.getByTestId('compose-rich-editor-editor');
const writeRich = (html: string) => {
  fireEvent.press(screen.getByTestId('compose-rich'));
  fireEvent(editor(), 'message', {
    nativeEvent: { data: JSON.stringify({ type: 'change', html }) },
  });
  fireEvent.press(screen.getByTestId('compose-rich-editor-done'));
};

beforeEach(() => {
  jest.clearAllMocks();
  clearComposeDrafts();
  useAuthStore.setState({ user: null });
  serve();
});

describe('rich text', () => {
  it('sends the email as it was written, and refuses an empty one', async () => {
    await open();
    fireEvent.press(screen.getByTestId('compose-mode-rich'));
    await send();
    expect(screen.getByTestId('compose-rich-error')).toHaveTextContent('Write a message.');
    writeRich('<h2>Hi</h2><p>Are <strong>weekends</strong> free?</p>');
    await send();
    expect(callsTo(docs.CrmAppComposeVenueEmailDocument)[0]?.[1]).toEqual({
      id: 'v1',
      contact_email: 'meera@hall.in',
      subject: 'Regarding Meera',
      body: '<h2>Hi</h2><p>Are <strong>weekends</strong> free?</p>',
      provider_id: 'p1',
      attachments: [],
    });
    expect(onResult).toHaveBeenCalledWith('Email sent', true);
    expect(onClose).toHaveBeenCalled();
  });

  it('keeps the plain and the rich message apart when switching between them', async () => {
    await open();
    fireEvent.changeText(screen.getByTestId('compose-message'), 'plain <words>');
    fireEvent.press(screen.getByTestId('compose-mode-rich'));
    expect(screen.queryByTestId('compose-message')).toBeNull();
    writeRich('<p>rich</p>');
    fireEvent.press(screen.getByTestId('compose-mode-text'));
    expect(screen.getByTestId('compose-message').props.value).toBe('plain <words>');
    await send();
    expect(callsTo(docs.CrmAppComposeVenueEmailDocument)[0]?.[1]).toMatchObject({
      body: 'plain &lt;words&gt;',
    });
  });

  it('improves the email with the portal composer’s context', async () => {
    serve(
      new Map<unknown, Handler>([
        [CrmAppImproveRichTextDocument, () => ({ aiImproveRichText: '<p>Better</p>' })],
      ]),
    );
    await open();
    fireEvent.press(screen.getByTestId('compose-mode-rich'));
    writeRich('<p>bad</p>');
    fireEvent.press(screen.getByTestId('compose-rich'));
    await act(async () => fireEvent.press(screen.getByTestId('compose-rich-editor-improve')));
    expect(callsTo(CrmAppImproveRichTextDocument)[0]?.[1]).toEqual({
      input: { html: '<p>bad</p>', context: 'CRM lead email' },
    });
    fireEvent.press(screen.getByTestId('compose-rich-editor-done'));
    expect(screen.getByLabelText('Message: Better')).toBeOnTheScreen();
  });
});

describe('template preview', () => {
  it('shows the email as it will be sent, and again after a value is edited', async () => {
    await open();
    fireEvent.press(screen.getByTestId('compose-mode-template'));
    fireEvent.press(await screen.findByTestId('compose-template-t1'));
    expect(screen.getByTestId('compose-preview').props.source).toEqual({ html: '' });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 700));
    });
    expect(screen.getByTestId('compose-preview').props.source).toEqual({
      html: '<p>Dear Meera</p>',
    });
    expect(screen.getByTestId('compose-preview').props.javaScriptEnabled).toBe(false);
    fireEvent.changeText(screen.getByTestId('compose-var-venue_name'), 'Grand Hall');
    // Until it has rendered with the new value there is nothing ready to send.
    await send();
    expect(screen.getByTestId('compose-error')).toHaveTextContent(
      'The template is still being prepared. Try Send again in a moment.',
      { exact: false },
    );
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 700));
    });
    expect(screen.getByTestId('compose-preview').props.source).toEqual({
      html: '<p>Dear Grand Hall</p>',
    });
    await send();
    expect(callsTo(docs.CrmAppComposeVenueEmailDocument)[0]?.[1]).toMatchObject({
      subject: 'Hello Grand Hall',
      body: '<p>Dear Grand Hall</p>',
    });
  });
});

describe('the To badge', () => {
  it('shows the address’s status and checks it on a tap', async () => {
    serve(
      new Map<unknown, Handler>([
        [
          CrmAppVerifyEmailDocument,
          () => ({
            crmVerifyEmail: {
              email: 'meera@hall.in',
              status: 'VERIFIED',
              created_at: '2026-11-25T10:00:00.000Z',
              suggestion: '',
            },
          }),
        ],
      ]),
    );
    await open();
    const badge = await screen.findByTestId('email-status-risky');
    await act(async () => fireEvent.press(badge));
    expect(callsTo(CrmAppVerifyEmailDocument)[0]?.[1]).toEqual({ email: 'meera@hall.in' });
    expect(screen.getByTestId('email-status-verified')).toBeOnTheScreen();
  });

  it('says why a check failed, and follows the address once it is complete', async () => {
    serve(
      new Map<unknown, Handler>([
        [CrmAppVerifyEmailDocument, () => Promise.reject(new Error('Reacher is down'))],
      ]),
    );
    await open();
    const badge = await screen.findByTestId('email-status-risky');
    await act(async () => fireEvent.press(badge));
    expect(screen.getByTestId('compose-verify-error')).toHaveTextContent('Reacher is down');
    fireEvent.changeText(screen.getByTestId('compose-to'), 'not an address');
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 600));
    });
    expect(screen.queryByTestId('email-status-risky')).toBeNull();
    fireEvent.changeText(screen.getByTestId('compose-to'), 'asha@hall.in');
    expect(
      await screen.findByTestId('email-status-not_checked', {}, { timeout: 2000 }),
    ).toBeOnTheScreen();
  });
});

describe('unsent emails', () => {
  const write = () => {
    fireEvent.changeText(screen.getByTestId('compose-subject'), 'Weekend slots');
    fireEvent.press(screen.getByTestId('compose-mode-rich'));
    writeRich('<p>Half <b>written</b></p>');
  };

  it('keeps what was written when closed, and says so when it opens again', async () => {
    const view = await open();
    expect(screen.queryByTestId('compose-draft-restored')).toBeNull();
    write();
    fireEvent.press(screen.getByTestId('compose-email-close'));
    expect(onClose).toHaveBeenCalled();
    view.unmount();
    await open();
    expect(screen.getByTestId('compose-draft-restored')).toHaveTextContent(
      'This is the email you left unsent. Cancel discards it.',
    );
    expect(screen.getByTestId('compose-subject').props.value).toBe('Weekend slots');
    expect(
      within(screen.getByTestId('compose-rich-preview')).getByText('Half written'),
    ).toBeOnTheScreen();
  });

  it('keeps a picked template with its edited values', async () => {
    const view = await open();
    fireEvent.press(screen.getByTestId('compose-mode-template'));
    fireEvent.press(await screen.findByTestId('compose-template-t1'));
    fireEvent.changeText(screen.getByTestId('compose-var-venue_name'), 'Grand Hall');
    fireEvent.press(screen.getByTestId('compose-email-close'));
    view.unmount();
    await open();
    expect((await screen.findByTestId('compose-var-venue_name')).props.value).toBe('Grand Hall');
  });

  it('keeps nothing of an email left as it opened, cancelled or sent', async () => {
    let view = await open();
    fireEvent.press(screen.getByTestId('compose-email-close'));
    view.unmount();
    view = await open();
    expect(screen.queryByTestId('compose-draft-restored')).toBeNull();
    write();
    fireEvent.press(screen.getByTestId('compose-email-close'));
    view.unmount();
    view = await open();
    fireEvent.press(screen.getByTestId('compose-cancel'));
    view.unmount();
    view = await open();
    expect(screen.queryByTestId('compose-draft-restored')).toBeNull();
    write();
    await send();
    view.unmount();
    await open();
    expect(screen.queryByTestId('compose-draft-restored')).toBeNull();
  });

  it('keeps an email the server could not send', async () => {
    serve(
      new Map<unknown, Handler>([
        [
          docs.CrmAppComposeVenueEmailDocument,
          () => ({ emailVenueLeadContact: { ok: false, message: 'SMTP refused' } }),
        ],
      ]),
    );
    const view = await open();
    write();
    await send();
    expect(onResult).toHaveBeenCalledWith('SMTP refused', false);
    view.unmount();
    await open();
    expect(screen.getByTestId('compose-draft-restored')).toBeOnTheScreen();
  });

  it('keeps each contact’s email apart, and one person’s from another’s', async () => {
    useAuthStore.setState({ user: { user_id: 'u1', roles: [] } });
    let view = await open();
    write();
    fireEvent.press(screen.getByTestId('compose-email-close'));
    view.unmount();
    view = await open({ displayName: 'Ravi', email: 'ravi@hall.in' });
    expect(screen.queryByTestId('compose-draft-restored')).toBeNull();
    view.unmount();
    useAuthStore.setState({ user: { user_id: 'u2', roles: [] } });
    view = await open();
    expect(screen.queryByTestId('compose-draft-restored')).toBeNull();
    view.unmount();
    useAuthStore.setState({ user: { user_id: 'u1', roles: [] } });
    await open();
    expect(screen.getByTestId('compose-draft-restored')).toBeOnTheScreen();
  });
});

describe('email rules', () => {
  const schema = makeLeadEmailSchema(fallbackT);
  const messages = (over: object) => {
    const result = schema.safeParse({ ...leadEmailDefaults('a@b.co', 'Hi'), ...over });
    return result.success ? [] : result.error.issues.map((issue) => issue.message);
  };

  it('asks for what the chosen kind of message needs, and only that', () => {
    expect(messages({ message: 'Hello' })).toEqual([]);
    expect(messages({ mode: 'text' })).toEqual(['Write a message.']);
    expect(messages({ mode: 'rich', rich_html: '<p><br></p>', subject: ' ' })).toEqual([
      'Enter a subject.',
      'Write a message.',
    ]);
    expect(messages({ mode: 'rich', rich_html: '<img src="https://x/a.png">' })).toEqual([]);
    expect(messages({ mode: 'template', subject: '' })).toEqual(['Pick a template.']);
    expect(messages({ mode: 'template', template_id: 't1', subject: '' })).toEqual([]);
  });
});
