import { projectRequest } from '../../aisensy.project';
import { SESSION_TEXT_LIMIT, sendSessionText, sessionMessageId } from '../../aisensy.session';

jest.mock('../../aisensy.project', () => ({ projectRequest: jest.fn() }));

/** A session message: free text inside the 24-hour window, sent through the Project API as the chosen number. */

const mockRequest = projectRequest as jest.Mock;
const badInput = (message: string) => expect.objectContaining({ message, extensions: { code: 'BAD_USER_INPUT' } });

describe('sessionMessageId', () => {
  it('reads the id out of either answer shape', () => {
    expect(sessionMessageId({ messages: [{ id: 'wamid.1' }] })).toBe('wamid.1');
    expect(sessionMessageId({ data: { messages: [{ id: 'wamid.2' }] } })).toBe('wamid.2');
    expect(sessionMessageId({ id: 'wamid.3' })).toBe('wamid.3');
    expect(sessionMessageId({ data: { id: 'wamid.4' } })).toBe('wamid.4');
  });

  it('is empty when there is no string id', () => {
    expect(sessionMessageId(null)).toBe('');
    expect(sessionMessageId('ok')).toBe('');
    expect(sessionMessageId({ messages: [] })).toBe('');
    expect(sessionMessageId({ messages: ['wamid.5'] })).toBe('');
    expect(sessionMessageId({ messages: [{ id: 42 }] })).toBe('');
    expect(sessionMessageId({ data: 'x', id: 7 })).toBe('');
  });
});

describe('sendSessionText', () => {
  it('posts a Meta-shaped text message as the chosen number and answers its id', async () => {
    mockRequest.mockResolvedValueOnce({ messages: [{ id: 'wamid.1' }] });
    await expect(sendSessionText('second', '+919876543210', '  Hello there  ')).resolves.toBe('wamid.1');
    expect(mockRequest).toHaveBeenCalledWith(
      'messages',
      { to: '919876543210', type: 'text', recipient_type: 'individual', text: { body: 'Hello there' } },
      undefined,
      'second'
    );
  });

  it('answers an empty id when AiSensy accepted the message without one', async () => {
    mockRequest.mockResolvedValueOnce({ success: true });
    await expect(sendSessionText(undefined, '919876543210', 'Hi')).resolves.toBe('');
    expect(mockRequest).toHaveBeenCalledWith('messages', expect.any(Object), undefined, undefined);
  });

  it('refuses a number WhatsApp cannot reach before calling AiSensy', async () => {
    await expect(sendSessionText('default', '12345', 'Hi')).rejects.toEqual(badInput('The contact has no valid WhatsApp number'));
    expect(mockRequest).not.toHaveBeenCalled();
  });

  it('refuses an empty reply', async () => {
    await expect(sendSessionText('default', '919876543210', '   ')).rejects.toEqual(badInput('The reply came out empty'));
    expect(mockRequest).not.toHaveBeenCalled();
  });

  it('takes a message of exactly the limit and refuses one character more', async () => {
    mockRequest.mockResolvedValueOnce({ id: 'wamid.9' });
    await expect(sendSessionText('default', '919876543210', 'x'.repeat(SESSION_TEXT_LIMIT))).resolves.toBe('wamid.9');
    await expect(sendSessionText('default', '919876543210', 'x'.repeat(SESSION_TEXT_LIMIT + 1))).rejects.toEqual(
      badInput(`A WhatsApp message takes up to ${SESSION_TEXT_LIMIT} characters`)
    );
    expect(mockRequest).toHaveBeenCalledTimes(1);
  });

  it('lets AiSensy’s refusal (outside the 24-hour window) reach the caller', async () => {
    mockRequest.mockRejectedValueOnce(new Error('Re-engagement message: more than 24 hours have passed'));
    await expect(sendSessionText('default', '919876543210', 'Hi')).rejects.toThrow('more than 24 hours');
  });
});
