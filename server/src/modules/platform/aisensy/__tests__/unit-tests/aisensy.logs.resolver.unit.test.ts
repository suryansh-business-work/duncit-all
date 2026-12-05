/**
 * Who may read the AiSensy logs. The reading itself is the service's
 * (aisensy.logs.int.test.ts); here, that the door is shut to everyone else and
 * that an allowed reader's filter and page reach the service untouched.
 */
import { makeContext } from '@test/harness';
import { listAisensyApiLogs, listAisensyWebhookLogs } from '../../aisensy.logs.service';
import { AISENSY_LOG_READERS, aisensyLogResolvers } from '../../aisensy.logs.resolver';

jest.mock('../../aisensy.logs.service', () => ({ listAisensyApiLogs: jest.fn(), listAisensyWebhookLogs: jest.fn() }));

const apiLogs = listAisensyApiLogs as jest.Mock;
const webhookLogs = listAisensyWebhookLogs as jest.Mock;
const { aisensyApiLogs, aisensyWebhookLogs } = aisensyLogResolvers.Query;
const PAGE = { rows: [], total: 0, page: 1, page_size: 25 };

/** What a resolver threw, or null when it did not. */
function errorOf(run: () => unknown): unknown {
  try {
    run();
  } catch (error) {
    return error;
  }
  return null;
}

beforeEach(() => {
  apiLogs.mockResolvedValue(PAGE);
  webhookLogs.mockResolvedValue(PAGE);
});

describe('who may read', () => {
  it('is the AiSensy managers and the WhatsApp log readers, without city admins', () => {
    expect(AISENSY_LOG_READERS).toEqual(['SUPER_ADMIN', 'TECH_MANAGER', 'COMMUNICATIONS_MANAGER', 'LOGS_MANAGER']);
  });

  it.each(AISENSY_LOG_READERS)('lets %s read both logs', async (role) => {
    const ctx = makeContext({ id: 'u1', roles: [role] });
    await expect(aisensyApiLogs({}, {}, ctx)).resolves.toBe(PAGE);
    await expect(aisensyWebhookLogs({}, {}, ctx)).resolves.toBe(PAGE);
  });

  it.each(['CITY_ADMIN', 'MARKETING_MANAGER', 'USER'])('refuses %s with FORBIDDEN and reads nothing', (role) => {
    const ctx = makeContext({ id: 'u1', roles: [role] });
    expect(errorOf(() => aisensyApiLogs({}, {}, ctx))).toMatchObject({ extensions: { code: 'FORBIDDEN' } });
    expect(errorOf(() => aisensyWebhookLogs({}, {}, ctx))).toMatchObject({ extensions: { code: 'FORBIDDEN' } });
    expect(apiLogs).not.toHaveBeenCalled();
    expect(webhookLogs).not.toHaveBeenCalled();
  });

  it('refuses a signed-out caller and reads nothing', () => {
    expect(errorOf(() => aisensyApiLogs({}, {}, makeContext(null)))).toMatchObject({ extensions: { code: 'UNAUTHENTICATED' } });
    expect(errorOf(() => aisensyWebhookLogs({}, {}, makeContext(null)))).toMatchObject({ extensions: { code: 'UNAUTHENTICATED' } });
    expect(apiLogs).not.toHaveBeenCalled();
    expect(webhookLogs).not.toHaveBeenCalled();
  });
});

it('hands the filter and the page to the service as given', async () => {
  const ctx = makeContext({ id: 'u1', roles: ['TECH_MANAGER'] });
  const apiArgs = { filter: { operation: 'campaign.send', ok: false }, page: 2, page_size: 50 };
  const webhookArgs = { filter: { result: 'REJECTED' as const }, page: 3, page_size: 10 };

  await aisensyApiLogs({}, apiArgs, ctx);
  await aisensyWebhookLogs({}, webhookArgs, ctx);

  expect(apiLogs).toHaveBeenCalledWith(apiArgs.filter, apiArgs);
  expect(webhookLogs).toHaveBeenCalledWith(webhookArgs.filter, webhookArgs);
});
