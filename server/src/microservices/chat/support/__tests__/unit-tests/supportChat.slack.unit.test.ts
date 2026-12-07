/**
 * New Chat-with-Us Slack hook. What matters: the link opens Live Chat on this
 * session (`?session=<id>`), the first message is the trimmed summary (empty
 * when there is none), and a missing user leaves the fields blank.
 */
const queueSlackAlert = jest.fn();
jest.mock('@modules/platform/slack/alerts/slackAlert.notify', () => ({
  queueSlackAlert: (...args: unknown[]) => queueSlackAlert(...args),
}));

import { announceChat } from '../../supportChat.slack';

const F = (key: string) => `email.slackAlert.field.${key}`;

beforeEach(() => queueSlackAlert.mockReset());

describe('announceChat', () => {
  it('announces the session with its trimmed first message', () => {
    announceChat({ id: 'sess1', ticket_no: 'CH-1', user: { name: 'Asha', phone: '+910000000001' } }, '  Hi, I need help  ');
    expect(queueSlackAlert).toHaveBeenCalledWith({
      event: 'SUPPORT_CHAT',
      entityId: 'sess1',
      reference: 'CH-1',
      path: '/live-chat',
      query: { session: 'sess1' },
      summary: 'Hi, I need help',
      fields: [
        { label: F('user'), value: 'Asha' },
        { label: F('phone'), value: '+910000000001' },
      ],
    });
  });

  it.each([null, undefined])('sends an empty summary when the first message is %s and no user', (first) => {
    announceChat({ id: 'sess2', ticket_no: 'CH-2', user: null }, first);
    const notice = queueSlackAlert.mock.calls[0][0];
    expect(notice.summary).toBe('');
    expect(notice.fields).toEqual([
      { label: F('user'), value: undefined },
      { label: F('phone'), value: undefined },
    ]);
  });
});
