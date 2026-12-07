/**
 * faqSubmissionService.submit → Support Slack alert. What matters: a saved FAQ
 * question is announced with the stored record (blank email / category saved
 * as null), whether or not the asker left an email; a question refused by the
 * schema is never written or announced.
 */
const announceFaqSubmission = jest.fn();
const create = jest.fn();
const sendEmail = jest.fn();

jest.mock('../../faqSubmission.slack', () => ({ announceFaqSubmission: (d: unknown) => announceFaqSubmission(d) }));
jest.mock('../../faqSubmission.model', () => ({ FaqSubmissionModel: { create: (a: unknown) => create(a) } }));
jest.mock('@services/email/email.service', () => ({ sendEmail: (a: unknown) => sendEmail(a) }));
jest.mock('@modules/platform/settings/settings.service', () => ({ settingsService: { getBranding: async () => ({ app_name: 'Duncit' }) } }));
jest.mock('@config/url-configs', () => ({ getUrlConfigs: async () => ({ supportEmail: 'support@example.com' }) }));
jest.mock('@utils/table-query', () => ({ runTableQuery: jest.fn() }));

import { faqSubmissionService } from '../../faqSubmission.service';

beforeEach(() => {
  jest.clearAllMocks();
  create.mockImplementation(async (fields: Record<string, unknown>) => ({ _id: 'faq1', status: 'NEW', ...fields }));
  sendEmail.mockResolvedValue(undefined);
});

describe('faqSubmissionService.submit Slack alert', () => {
  it('announces the saved question and still acknowledges by email', async () => {
    await faqSubmissionService.submit({ question: 'Can I bring my dog?', email: 'a@x.com', super_category_slug: 'pets' });
    expect(announceFaqSubmission).toHaveBeenCalledWith({
      _id: 'faq1',
      status: 'NEW',
      question: 'Can I bring my dog?',
      email: 'a@x.com',
      super_category_slug: 'pets',
    });
    expect(sendEmail).toHaveBeenCalledWith(expect.objectContaining({ to: 'a@x.com', template: 'faq-received' }));
  });

  it('announces an anonymous question with null email and category', async () => {
    await faqSubmissionService.submit({ question: 'What are your hours?' });
    expect(announceFaqSubmission).toHaveBeenCalledWith(expect.objectContaining({ question: 'What are your hours?', email: null, super_category_slug: null }));
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it('announces nothing for a question refused by validation', async () => {
    await expect(faqSubmissionService.submit({ question: 'Hi' })).rejects.toMatchObject({ extensions: { code: 'BAD_USER_INPUT' } });
    expect(create).not.toHaveBeenCalled();
    expect(announceFaqSubmission).not.toHaveBeenCalled();
  });
});
