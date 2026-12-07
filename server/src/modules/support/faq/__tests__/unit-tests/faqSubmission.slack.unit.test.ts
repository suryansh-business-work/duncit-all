/**
 * FAQ-question Slack hook. What matters: the FAQ-<id tail> reference, the
 * submissions list as the link (there is no single-question page), the
 * question as summary and the asker's email / category as fields.
 */
const queueSlackAlert = jest.fn();
jest.mock('@modules/platform/slack/alerts/slackAlert.notify', () => ({
  queueSlackAlert: (...args: unknown[]) => queueSlackAlert(...args),
}));

import { Types } from 'mongoose';
import { announceFaqSubmission } from '../../faqSubmission.slack';

const F = (key: string) => `email.slackAlert.field.${key}`;

beforeEach(() => queueSlackAlert.mockReset());

describe('announceFaqSubmission', () => {
  it('announces the question with email and category', () => {
    announceFaqSubmission({
      _id: new Types.ObjectId('64b7f0c2a1b2c3d4e5f6abcd'),
      question: 'Can I bring my dog?',
      email: 'a@x.com',
      super_category_slug: 'pets',
    });
    expect(queueSlackAlert).toHaveBeenCalledWith({
      event: 'SUPPORT_FAQ_SUBMISSION',
      entityId: '64b7f0c2a1b2c3d4e5f6abcd',
      reference: 'FAQ-F6ABCD',
      path: '/faqs/submissions',
      summary: 'Can I bring my dog?',
      fields: [
        { label: F('email'), value: 'a@x.com' },
        { label: F('category'), value: 'pets' },
      ],
    });
  });

  it('leaves email and category empty for an anonymous question', () => {
    announceFaqSubmission({ _id: 'q1', question: 'Hours?', email: null });
    const notice = queueSlackAlert.mock.calls[0][0];
    expect(notice.reference).toBe('FAQ-Q1');
    expect(notice.fields).toEqual([
      { label: F('email'), value: null },
      { label: F('category'), value: undefined },
    ]);
  });
});
