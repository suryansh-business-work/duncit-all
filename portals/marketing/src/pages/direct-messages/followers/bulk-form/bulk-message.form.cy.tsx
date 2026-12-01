import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { renderWithProviders } from '../../../../../__tests__/testkit';
import { bulkPreviewErrorMock, bulkPreviewMock, queueFollowerMessagesErrorMock, queueFollowerMessagesMock } from '../../../../../__tests__/mocks';
import type { SocialFollowerBulkPreview } from '../queries';
import { BULK_MAX_LENGTH, BulkDialog, BulkMessageForm, bulkMessageSchema } from '.';

const dialogsMock = vi.hoisted(() => ({ notify: vi.fn() }));
vi.mock('@duncit/dialogs', async (importOriginal) => ({ ...(await importOriginal<typeof import('@duncit/dialogs')>()), notify: dialogsMock.notify }));

const t = (key: string, options?: { vars?: Record<string, string | number> }) => (options?.vars ? `${key}:${JSON.stringify(options.vars)}` : key);
const ALL: SocialFollowerBulkPreview = { chosen: 2, sendable: 2, left_out: [] };
const write = (value: string) => fireEvent.change(screen.getByRole('textbox', { name: 'Message' }), { target: { value } });
const submit = () => fireEvent.click(screen.getByTestId('follower-bulk-submit'));

afterEach(() => vi.clearAllMocks());

describe('bulkMessageSchema', () => {
  const schema = bulkMessageSchema(t);
  const messages = (text: string) => {
    const result = schema.safeParse({ text });
    return result.success ? '' : result.error.issues.map((issue) => issue.message).join(' ');
  };

  it('takes words that fit every network, with only {name} left to fill itself in', () => {
    expect(BULK_MAX_LENGTH).toBe(1000);
    expect(schema.safeParse({ text: ' Hi {name}, see you Sunday ' })).toEqual({ success: true, data: { text: 'Hi {name}, see you Sunday' } });
    expect(messages(' ')).toBe('marketing.followers.wordsRequired');
    expect(messages('x'.repeat(1001))).toBe('marketing.followers.wordsTooLong:{"max":1000}');
    expect(messages('Hi {name}, on [day]')).toBe('marketing.followers.bulkBlanks:{"blank":"[day]"}');
  });
});

describe('BulkMessageForm', () => {
  const renderForm = (preview = ALL, over: Partial<Parameters<typeof BulkMessageForm>[0]> = {}) => {
    const props = { preview, busy: false, serverError: null, onSubmit: vi.fn(async () => undefined), onCancel: vi.fn(), ...over };
    renderWithProviders(<BulkMessageForm {...props} />);
    return props;
  };

  it('says who it reaches and leaves out and why, and sends the words trimmed', async () => {
    const { onSubmit } = renderForm({
      chosen: 4,
      sendable: 1,
      left_out: [
        { reason: 'NEVER_WROTE', count: 2 },
        { reason: 'TOO_SOON', count: 1 },
      ],
    });
    const preview = screen.getByTestId('follower-bulk-preview');
    expect(preview).toHaveTextContent('Goes to 1');
    expect(preview).toHaveTextContent('Leaves out 3');
    expect(preview).toHaveTextContent('Has not written to the account first: 2');
    expect(preview).toHaveTextContent('Messaged recently: 1');
    expect(screen.getByTestId('follower-bulk-submit')).toHaveTextContent('Send to 1');
    write(' Hi {name} ');
    submit();
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith({ text: 'Hi {name}' }, expect.anything()));
  });

  it('says what is wrong instead of sending, and shows the server’s refusal', async () => {
    const { onSubmit, onCancel } = renderForm(ALL, { serverError: 'It is off' });
    expect(screen.getByTestId('follower-bulk-preview')).not.toHaveTextContent('Leaves out');
    expect(screen.getByTestId('follower-bulk-error')).toHaveTextContent('It is off');
    write('On [day]');
    submit();
    expect(await screen.findByText('Fill in [day] first. Only {name} is filled in by itself.')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onCancel).toHaveBeenCalled();
  });

  it('cannot be sent to nobody', () => {
    renderForm({ chosen: 1, sendable: 0, left_out: [{ reason: 'LEFT', count: 1 }] });
    expect(screen.getByTestId('follower-bulk-preview')).toHaveTextContent('None of them can be in one send now.');
    expect(screen.getByTestId('follower-bulk-submit')).toBeDisabled();
    expect(screen.getByRole('textbox', { name: 'Message' })).toBeDisabled();
  });
});

describe('BulkDialog', () => {
  const ids = ['f1', 'f2'];
  const input = { follower_ids: ids, text: 'Hi' };
  const renderDialog = (mocks: MockedResponse[], over: readonly string[] = ids) => {
    const props = { ids: over, onClose: vi.fn(), onQueued: vi.fn() };
    renderWithProviders(<BulkDialog {...props} />, { mocks });
    return props;
  };
  const send = async () => {
    await screen.findByTestId('follower-bulk-form');
    write('Hi');
    submit();
  };

  it('asks who it reaches first, then queues it and closes', async () => {
    const { onClose, onQueued } = renderDialog([bulkPreviewMock(ids, ALL), queueFollowerMessagesMock(input, 2)]);
    expect(screen.getByRole('progressbar', { name: 'Checking who can be messaged' })).toBeInTheDocument();
    await send();
    await waitFor(() => expect(dialogsMock.notify).toHaveBeenCalledWith('Queued for 2. The message log shows each one.', 'success'));
    expect(onQueued).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('says none were queued when the server did not say how many', async () => {
    renderDialog([bulkPreviewMock(ids, ALL), queueFollowerMessagesMock(input, null)]);
    await send();
    await waitFor(() => expect(dialogsMock.notify).toHaveBeenCalledWith('Queued for 0. The message log shows each one.', 'success'));
  });

  it('keeps the server’s refusal in the dialog', async () => {
    const { onClose, onQueued } = renderDialog([bulkPreviewMock(ids, ALL), queueFollowerMessagesErrorMock(input, 'Sending to several is off')]);
    await send();
    expect(await screen.findByTestId('follower-bulk-error')).toHaveTextContent('Sending to several is off');
    expect(onQueued).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('has nothing to send while who it reaches cannot be told', async () => {
    renderDialog([bulkPreviewErrorMock(['f1'], 'Choose at most 25')], ['f1']);
    expect(await screen.findByRole('alert')).toHaveTextContent('Choose at most 25');
    expect(screen.getByRole('dialog', { name: 'Message 1 follower' })).toBeInTheDocument();
    expect(screen.queryByTestId('follower-bulk-form')).not.toBeInTheDocument();
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
  });
});
