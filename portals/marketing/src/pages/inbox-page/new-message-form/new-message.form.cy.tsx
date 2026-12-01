import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { renderWithProviders } from '../../../../__tests__/testkit';
import {
  makeInboxAccount,
  makeThread,
  sendNewMessageErrorMock,
  sendNewMessageMock,
  sendNewMessageNoDataMock,
  sendNewMessageStrangerMock,
} from '../../../../__tests__/mocks';
import { blankNewMessageValues, messageLength, messagingAccounts, newMessageMax, newMessageSchema, NewMessageDialog, NewMessageForm } from '.';

const dialogsMock = vi.hoisted(() => ({ notify: vi.fn() }));
vi.mock('@duncit/dialogs', async (importOriginal) => ({ ...(await importOriginal<typeof import('@duncit/dialogs')>()), notify: dialogsMock.notify }));
const copy = vi.hoisted(() => vi.fn());
vi.mock('@duncit/utils', async (importOriginal) => ({ ...(await importOriginal<typeof import('@duncit/utils')>()), copyToClipboard: copy }));

const t = (key: string, options?: { vars?: Record<string, string | number> }) => (options?.vars ? `${key}:${JSON.stringify(options.vars)}` : key);

const IG = makeInboxAccount({ id: 'ig', name: 'Duncit IG' });
const FB = makeInboxAccount({ id: 'fb', name: 'Duncit FB', platform: 'FACEBOOK' });
const ACCOUNTS = [IG, FB];

const messages = (result: ReturnType<ReturnType<typeof newMessageSchema>['safeParse']>) =>
  result.success ? '' : result.error.issues.map((issue) => issue.message).join(' ');

afterEach(() => vi.clearAllMocks());

describe('newMessageSchema', () => {
  const schema = newMessageSchema(t, ACCOUNTS);

  it('asks for an account, someone to write to and the words', () => {
    expect(messages(schema.safeParse({ account_id: '', recipient: ' ', text: ' ' }))).toBe(
      'marketing.inbox.newMessageAccountRequired marketing.inbox.newMessageRecipientRequired marketing.inbox.newMessageTextRequired'
    );
  });

  it('refuses a recipient that is neither an ID nor a username: spaces, a link, a bare @', () => {
    for (const recipient of ['asha k', 'https://instagram.com/asha', '@']) {
      expect(messages(schema.safeParse({ account_id: 'ig', recipient, text: 'Hi' }))).toBe('marketing.inbox.newMessageRecipientInvalid');
    }
  });

  it('takes an ID or an @username, trimmed', () => {
    expect(schema.safeParse({ account_id: 'ig', recipient: ' 1784140001 ', text: ' Hi ' })).toEqual({ success: true, data: { account_id: 'ig', recipient: '1784140001', text: 'Hi' } });
    expect(schema.safeParse({ account_id: 'ig', recipient: '@asha.k', text: 'Hi' }).success).toBe(true);
  });

  it('holds the words to the chosen account’s network, an emoji counting as one', () => {
    expect(messages(schema.safeParse({ account_id: 'ig', recipient: '@a', text: 'x'.repeat(1001) }))).toBe('marketing.inbox.newMessageTooLong:{"max":1000}');
    expect(schema.safeParse({ account_id: 'fb', recipient: '@a', text: 'x'.repeat(1001) }).success).toBe(true);
    expect(messages(schema.safeParse({ account_id: 'fb', recipient: '@a', text: 'x'.repeat(2001) }))).toBe('marketing.inbox.newMessageTooLong:{"max":2000}');
    expect(schema.safeParse({ account_id: 'ig', recipient: '@a', text: '🙂'.repeat(1000) }).success).toBe(true);
    expect(messageLength(' 🙂🙂 ')).toBe(2);
  });
});

describe('the accounts New message offers', () => {
  it('are connected Instagram, Facebook and X accounts holding the messaging permission, never a network without messages', () => {
    const accounts = [
      IG,
      FB,
      makeInboxAccount({ id: 'x', platform: 'X' }),
      makeInboxAccount({ id: 'threads', platform: 'THREADS' }),
      makeInboxAccount({ id: 'expired', status: 'EXPIRED' }),
      makeInboxAccount({ id: 'noperm', messaging_missing_permission: 'instagram_manage_messages' }),
    ];
    expect(messagingAccounts(accounts).map((account) => account.id)).toEqual(['ig', 'fb', 'x']);
  });

  it('start on the first account, or none when there is none, and fall back to Instagram’s limit', () => {
    expect(blankNewMessageValues(ACCOUNTS)).toEqual({ account_id: 'ig', recipient: '', text: '' });
    expect(blankNewMessageValues([])).toEqual({ account_id: '', recipient: '', text: '' });
    expect(newMessageMax(ACCOUNTS, 'fb')).toBe(2000);
    expect(newMessageMax(ACCOUNTS, '')).toBe(1000);
    expect(newMessageMax([makeInboxAccount({ id: 'x', platform: 'X' })], 'x')).toBe(10_000);
    expect(newMessageMax([makeInboxAccount({ id: 't', platform: 'THREADS' })], 't')).toBe(1000);
  });
});

describe('NewMessageForm', () => {
  const renderForm = (overrides: Partial<Parameters<typeof NewMessageForm>[0]> = {}) => {
    const props = { accounts: ACCOUNTS, busy: false, serverError: null, onSubmit: vi.fn(async () => true), onCancel: vi.fn(), ...overrides };
    renderWithProviders(<NewMessageForm {...props} />);
    return props;
  };
  const type = (name: string, value: string) => fireEvent.change(screen.getByRole('textbox', { name }), { target: { value } });

  it('says what is wrong instead of sending, and counts the characters against the account’s limit', async () => {
    const { onSubmit } = renderForm();
    expect(screen.getByText('0 / 1000 characters')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('new-message-send'));
    expect(await screen.findByText('Enter who it goes to.')).toBeInTheDocument();
    expect(screen.getByText('Write the message first.')).toBeInTheDocument();
    type('To', 'asha k');
    expect(await screen.findByText(/Enter an ID \(digits only\) or an @username/)).toBeInTheDocument();
    type('Message', 'Hello');
    expect(await screen.findByText('5 / 1000 characters')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('switches the limit with the account, and sends the trimmed message, clearing the form once it went', async () => {
    const { onSubmit } = renderForm();
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'From' }));
    fireEvent.click(within(await screen.findByRole('listbox')).getByRole('option', { name: 'Duncit FB · Facebook' }));
    expect(await screen.findByText('0 / 2000 characters')).toBeInTheDocument();
    type('To', ' @asha.k ');
    type('Message', ' See you ');
    fireEvent.click(screen.getByTestId('new-message-send'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith({ account_id: 'fb', recipient: '@asha.k', text: 'See you' }));
    await waitFor(() => expect(screen.getByRole('textbox', { name: 'Message' })).toHaveValue(''));
  });

  it('keeps what was typed when the send did not go', async () => {
    const { onSubmit } = renderForm({ onSubmit: vi.fn(async () => false), serverError: 'Window closed' });
    expect(screen.getByTestId('new-message-error')).toHaveTextContent('Window closed');
    type('To', '1784140001');
    type('Message', 'Hi');
    fireEvent.click(screen.getByTestId('new-message-send'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(screen.getByRole('textbox', { name: 'Message' })).toHaveValue('Hi');
  });

  it('says why nothing can be sent when no account can message, with Send off', () => {
    const { onCancel } = renderForm({ accounts: [] });
    expect(screen.getByTestId('new-message-no-accounts')).toHaveTextContent('No connected Instagram or Facebook account can send messages yet.');
    expect(screen.queryByRole('textbox', { name: 'To' })).not.toBeInTheDocument();
    expect(screen.getByTestId('new-message-send')).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onCancel).toHaveBeenCalled();
  });
});

describe('NewMessageDialog', () => {
  const input = { account_id: 'ig', recipient: '1784140001', text: 'Hi' };
  const renderDialog = (mocks: MockedResponse[]) => {
    const onSent = vi.fn();
    renderWithProviders(<NewMessageDialog accounts={[IG, makeInboxAccount({ id: 'li', name: 'Duncit LinkedIn', platform: 'LINKEDIN' })]} onClose={vi.fn()} onSent={onSent} />, { mocks });
    return onSent;
  };
  const send = () => {
    fireEvent.change(screen.getByRole('textbox', { name: 'To' }), { target: { value: input.recipient } });
    fireEvent.change(screen.getByRole('textbox', { name: 'Message' }), { target: { value: input.text } });
    fireEvent.click(screen.getByTestId('new-message-send'));
  };

  it('offers only the accounts that can message, and hands back the conversation the message went into', async () => {
    const onSent = renderDialog([sendNewMessageMock(input, makeThread({}, { id: 'dm9' }))]);
    expect(screen.getByRole('dialog', { name: 'New message' })).toBeInTheDocument();
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'From' }));
    expect(within(await screen.findByRole('listbox')).getAllByRole('option').map((option) => option.textContent)).toEqual(['Duncit IG · Instagram']);
    fireEvent.click(screen.getByRole('option', { name: 'Duncit IG · Instagram' }));
    send();
    await waitFor(() => expect(onSent).toHaveBeenCalledWith('dm9'));
    expect(dialogsMock.notify).toHaveBeenCalledWith('Message sent.', 'success');
  });

  it('shows the server’s refusal in the dialog', async () => {
    const onSent = renderDialog([sendNewMessageErrorMock(input, 'The messaging window is closed')]);
    send();
    expect(await screen.findByTestId('new-message-error')).toHaveTextContent('The messaging window is closed');
    expect(onSent).not.toHaveBeenCalled();
  });

  it('says the message was not confirmed when the server answers with nothing', async () => {
    const onSent = renderDialog([sendNewMessageNoDataMock(input)]);
    send();
    expect(await screen.findByTestId('new-message-error')).toHaveTextContent('The server did not confirm the message.');
    expect(onSent).not.toHaveBeenCalled();
    expect(dialogsMock.notify).not.toHaveBeenCalled();
  });
});

describe('a new message to someone who never wrote', () => {
  const PAGE = 'https://www.instagram.com/ourfavchapter_/';
  const REFUSED = 'Duncit IG can message only people who have written to it first.';
  const input = { account_id: 'ig', recipient: 'ourfavchapter_', text: 'Hello there' };
  const opened = vi.fn();

  /** Sends to a stranger and waits for the refusal. */
  const refused = async (profileUrl: unknown = PAGE) => {
    vi.stubGlobal('open', opened);
    renderWithProviders(<NewMessageDialog accounts={ACCOUNTS} onClose={vi.fn()} onSent={vi.fn()} />, { mocks: [sendNewMessageStrangerMock(input, REFUSED, profileUrl)] });
    fireEvent.change(screen.getByRole('textbox', { name: 'To' }), { target: { value: ` ${input.recipient} ` } });
    fireEvent.change(screen.getByRole('textbox', { name: 'Message' }), { target: { value: input.text } });
    fireEvent.click(screen.getByTestId('new-message-send'));
    expect(await screen.findByTestId('new-message-error')).toHaveTextContent(REFUSED);
  };

  afterEach(() => vi.unstubAllGlobals());

  it('offers their page on the network: the words are copied first, then the page opens in a new tab', async () => {
    copy.mockResolvedValue(true);
    await refused();
    expect(screen.getByTestId('new-message-by-hand')).toHaveTextContent('this copies your message and opens their page in Instagram.');
    fireEvent.change(screen.getByRole('textbox', { name: 'Message' }), { target: { value: '  Hello again ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Open in Instagram' }));
    await waitFor(() => expect(opened).toHaveBeenCalledWith(PAGE, '_blank', 'noopener,noreferrer'));
    expect(copy).toHaveBeenCalledWith('Hello again');
    expect(copy.mock.invocationCallOrder[0]).toBeLessThan(opened.mock.invocationCallOrder[0]);
    expect(dialogsMock.notify).toHaveBeenCalledWith('Message copied. Paste it in Instagram.', 'success');
    // Nothing was sent: what was written stays, to paste or to send once they write.
    expect(screen.getByRole('textbox', { name: 'Message' })).toHaveValue('  Hello again ');
  });

  it('still opens the page when the words could not be copied, and says so', async () => {
    copy.mockResolvedValue(false);
    await refused();
    fireEvent.click(screen.getByTestId('new-message-open-in'));
    await waitFor(() => expect(opened).toHaveBeenCalledWith(PAGE, '_blank', 'noopener,noreferrer'));
    expect(dialogsMock.notify).toHaveBeenCalledWith('The message could not be copied. Select it and copy it yourself.', 'error');
  });

  it('has nothing to copy from an empty message', async () => {
    await refused();
    fireEvent.change(screen.getByRole('textbox', { name: 'Message' }), { target: { value: '   ' } });
    await waitFor(() => expect(screen.getByTestId('new-message-open-in')).toBeDisabled());
  });

  it('is taken away once the form names someone else or another account, and is back with the one refused', async () => {
    await refused();
    const to = screen.getByRole('textbox', { name: 'To' });
    fireEvent.change(to, { target: { value: 'someone_else' } });
    await waitFor(() => expect(screen.queryByTestId('new-message-by-hand')).not.toBeInTheDocument());
    fireEvent.change(to, { target: { value: input.recipient } });
    expect(await screen.findByTestId('new-message-by-hand')).toBeInTheDocument();
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'From' }));
    fireEvent.click(within(await screen.findByRole('listbox')).getByRole('option', { name: 'Duncit FB · Facebook' }));
    await waitFor(() => expect(screen.queryByTestId('new-message-by-hand')).not.toBeInTheDocument());
  });

  it.each([null, '', 42])('is not offered when the server names no page (%j)', async (none) => {
    await refused(none);
    expect(screen.queryByTestId('new-message-by-hand')).not.toBeInTheDocument();
  });
});

describe('a new message with something left blank', () => {
  const renderForm = () => {
    const onSubmit = vi.fn(async () => true);
    renderWithProviders(<NewMessageForm accounts={ACCOUNTS} busy={false} serverError={null} onSubmit={onSubmit} onCancel={vi.fn()} />);
    fireEvent.change(screen.getByRole('textbox', { name: 'To' }), { target: { value: ' @asha ' } });
    return onSubmit;
  };
  const write = (value: string) => {
    fireEvent.change(screen.getByRole('textbox', { name: /Message/i }), { target: { value } });
    fireEvent.click(screen.getByTestId('new-message-send'));
  };

  it('is asked for what is missing, and goes out filled in', async () => {
    const onSubmit = renderForm();
    write('On [day]');
    expect(await screen.findByTestId('blanks-dialog')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
    fireEvent.change(screen.getByRole('textbox', { name: /day/ }), { target: { value: 'Sunday' } });
    fireEvent.click(screen.getByTestId('blanks-submit'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith({ account_id: 'ig', recipient: '@asha', text: 'On Sunday' }));
  });

  it('goes as written only when the sender says the brackets are meant', async () => {
    const onSubmit = renderForm();
    write('[Duncit] Hi');
    fireEvent.click(await screen.findByRole('button', { name: 'Send as written' }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith({ account_id: 'ig', recipient: '@asha', text: '[Duncit] Hi', allow_placeholders: true }));
  });
});
