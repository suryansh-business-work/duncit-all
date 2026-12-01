import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { renderWithProviders } from '../../../../../__tests__/testkit';
import { makeFollower, recordFollowerMessageMock, sendFollowerMessageErrorMock, sendFollowerMessageMock } from '../../../../../__tests__/mocks';
import type { SocialFollower } from '../queries';
import { BY_HAND_MAX, FollowerMessageForm, MessageDialog, followerMessageMax, followerMessageSchema } from '.';

const dialogsMock = vi.hoisted(() => ({ notify: vi.fn() }));
vi.mock('@duncit/dialogs', async (importOriginal) => ({ ...(await importOriginal<typeof import('@duncit/dialogs')>()), notify: dialogsMock.notify }));
const copy = vi.hoisted(() => vi.fn());
vi.mock('@duncit/utils', async (importOriginal) => ({ ...(await importOriginal<typeof import('@duncit/utils')>()), copyToClipboard: copy }));

const t = (key: string, options?: { vars?: Record<string, string | number> }) => (options?.vars ? `${key}:${JSON.stringify(options.vars)}` : key);
const BY_HAND = makeFollower({ reach: 'BY_HAND', reason: 'NEVER_WROTE', window_state: null, window_closes_at: null, conversation_id: null });
const write = (value: string) => fireEvent.change(screen.getByRole('textbox', { name: 'Message' }), { target: { value } });
const submit = () => fireEvent.click(screen.getByTestId('follower-message-submit'));

afterEach(() => vi.clearAllMocks());

describe('followerMessageSchema', () => {
  it('asks for words that fit, an emoji counting as one', () => {
    const schema = followerMessageSchema(t, 5);
    const messages = (text: string) => {
      const result = schema.safeParse({ text });
      return result.success ? '' : result.error.issues.map((issue) => issue.message).join(' ');
    };
    expect(messages('  ')).toBe('marketing.followers.wordsRequired');
    expect(messages('abcdef')).toBe('marketing.followers.wordsTooLong:{"max":5}');
    expect(schema.safeParse({ text: ' 🙂🙂🙂🙂🙂 ' })).toEqual({ success: true, data: { text: '🙂🙂🙂🙂🙂' } });
  });

  it('is held by the network from here, and by the log by hand', () => {
    expect(followerMessageMax(makeFollower())).toBe(1000);
    expect(followerMessageMax(makeFollower({ max_length: null }))).toBe(BY_HAND_MAX);
    expect(followerMessageMax(BY_HAND)).toBe(BY_HAND_MAX);
  });
});

describe('FollowerMessageForm', () => {
  const renderForm = (follower: SocialFollower = makeFollower(), over: Partial<Parameters<typeof FollowerMessageForm>[0]> = {}) => {
    const props = { follower, busy: false, serverError: null, onSubmit: vi.fn(async () => true), onCancel: vi.fn(), ...over };
    renderWithProviders(<FollowerMessageForm {...props} />);
    return props;
  };

  it('says who it goes from and until when, counts the characters, and sends the words trimmed', async () => {
    const { onSubmit } = renderForm();
    expect(screen.getByText('From Duncit IG on Instagram')).toBeInTheDocument();
    expect(screen.getByText(/^Can be messaged until/)).toBeInTheDocument();
    expect(screen.queryByTestId('follower-by-hand')).not.toBeInTheDocument();
    write(' Hello ');
    expect(await screen.findByText('5 / 1000 characters')).toBeInTheDocument();
    submit();
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith({ text: 'Hello' }));
  });

  it('says what is missing instead of sending, and shows the server’s refusal', async () => {
    const { onSubmit, onCancel } = renderForm(makeFollower({ platform: 'X', window_closes_at: null }), { serverError: 'The window is closed' });
    expect(screen.queryByText(/^Can be messaged until/)).not.toBeInTheDocument();
    expect(screen.getByTestId('follower-message-error')).toHaveTextContent('The window is closed');
    submit();
    expect(await screen.findByText('Write the message first.')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onCancel).toHaveBeenCalled();
  });

  it('asks for what is left blank, and goes out filled in', async () => {
    const { onSubmit } = renderForm();
    write('On [day]');
    submit();
    fireEvent.change(await screen.findByRole('textbox', { name: /day/ }), { target: { value: 'Sunday' } });
    fireEvent.click(screen.getByTestId('blanks-submit'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith({ text: 'On Sunday' }));
  });

  it('goes as written only when the sender says the brackets are meant', async () => {
    const { onSubmit } = renderForm();
    write('[Duncit] Hi');
    submit();
    fireEvent.click(await screen.findByRole('button', { name: 'Send as written' }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith({ text: '[Duncit] Hi', allow_placeholders: true }));
  });

  it('by hand: says why, copies the words, opens the person’s page, and records it', async () => {
    copy.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    const { onSubmit } = renderForm(BY_HAND);
    expect(screen.getByTestId('follower-by-hand')).toHaveTextContent('Has not written to the account first');
    expect(screen.getByRole('link', { name: 'Open profile' })).toHaveAttribute('href', 'https://www.instagram.com/asha.k/');
    expect(screen.getByTestId('follower-copy')).toBeDisabled();
    write(' Hi Asha ');
    await waitFor(() => expect(screen.getByTestId('follower-copy')).toBeEnabled());
    fireEvent.click(screen.getByTestId('follower-copy'));
    await waitFor(() => expect(dialogsMock.notify).toHaveBeenCalledWith('Message copied.', 'success'));
    expect(copy).toHaveBeenCalledWith('Hi Asha');
    fireEvent.click(screen.getByTestId('follower-copy'));
    await waitFor(() => expect(dialogsMock.notify).toHaveBeenCalledWith('The message could not be copied. Select it and copy it yourself.', 'error'));
    expect(screen.getByTestId('follower-message-submit')).toHaveTextContent('I sent it');
    submit();
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith({ text: 'Hi Asha' }));
  });

  it('by hand: has no page to open when the network gave none', () => {
    renderForm({ ...BY_HAND, profile_url: '' });
    expect(screen.queryByRole('link', { name: 'Open profile' })).not.toBeInTheDocument();
  });
});

describe('MessageDialog', () => {
  const input = { follower_id: 'f1', text: 'Hello' };
  const renderDialog = (mocks: MockedResponse[], follower = makeFollower()) => {
    const props = { follower, onClose: vi.fn(), onSent: vi.fn() };
    renderWithProviders(<MessageDialog {...props} />, { mocks });
    write('Hello');
    submit();
    return props;
  };

  it('sends it, says so, and closes', async () => {
    const { onClose, onSent } = renderDialog([sendFollowerMessageMock(input)]);
    await waitFor(() => expect(dialogsMock.notify).toHaveBeenCalledWith('Message sent.', 'success'));
    expect(onSent).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('records one sent by hand, through its own operation', async () => {
    const { onSent } = renderDialog([recordFollowerMessageMock(input)], BY_HAND);
    await waitFor(() => expect(dialogsMock.notify).toHaveBeenCalledWith('Recorded in the message log.', 'success'));
    expect(onSent).toHaveBeenCalledTimes(1);
  });

  it('keeps the server’s refusal in the dialog, with the words still there', async () => {
    const { onClose, onSent } = renderDialog([sendFollowerMessageErrorMock(input, 'The messaging window is closed')]);
    expect(await screen.findByTestId('follower-message-error')).toHaveTextContent('The messaging window is closed');
    expect(screen.getByRole('textbox', { name: 'Message' })).toHaveValue('Hello');
    expect(onSent).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('does not say sent when the server did not confirm it', async () => {
    const { onSent } = renderDialog([sendFollowerMessageMock(input, null)]);
    expect(await screen.findByTestId('follower-message-error')).toHaveTextContent('The server did not confirm the message.');
    expect(onSent).not.toHaveBeenCalled();
    expect(dialogsMock.notify).not.toHaveBeenCalled();
  });
});
