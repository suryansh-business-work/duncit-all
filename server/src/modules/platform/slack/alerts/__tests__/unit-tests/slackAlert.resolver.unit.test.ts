/**
 * Who may see and change each console's Slack alerts. Support's seats read and
 * write their own routes; Finance's analyst seat may read but not move money
 * alerts; Communications may do both for either console and alone reads the
 * delivery logs. A refusal never reaches the service, and a save is stamped
 * with the signed-in user's id.
 */
import type { GraphQLContext } from '@context';

jest.mock('../../slackAlert.service', () => ({
  slackAlertService: {
    settings: jest.fn().mockResolvedValue('settings'),
    logs: jest.fn().mockResolvedValue('logs'),
    logSummary: jest.fn().mockResolvedValue('summary'),
    update: jest.fn().mockResolvedValue('updated'),
    sendTest: jest.fn().mockResolvedValue('tested'),
  },
}));

import { slackAlertResolvers } from '../../slackAlert.resolver';
import { slackAlertService } from '../../slackAlert.service';

const ctx = (roles: string[] | null): GraphQLContext => ({ user: roles ? { id: 'staff-7', roles } : null }) as unknown as GraphQLContext;
const forbidden = expect.objectContaining({ extensions: expect.objectContaining({ code: 'FORBIDDEN' }) });

const { Query, Mutation } = slackAlertResolvers;
const routes = [{ event: 'SUPPORT_SOS', channel_id: 'C0123ABCD' }];

beforeEach(() => jest.clearAllMocks());

describe('slackAlertSettings', () => {
  it.each(['SUPER_ADMIN', 'COMMUNICATIONS_MANAGER', 'SUPPORT_MANAGER', 'SUPPORT_USER'])('lets %s read Support', async (role) => {
    await expect(Query.slackAlertSettings({}, { portal: 'SUPPORT' }, ctx([role]))).resolves.toBe('settings');
    expect(slackAlertService.settings).toHaveBeenCalledWith('SUPPORT');
  });

  it.each(['SUPER_ADMIN', 'COMMUNICATIONS_MANAGER', 'FINANCE_MANAGER', 'FINANCE_USER'])('lets %s read Finance', async (role) => {
    await expect(Query.slackAlertSettings({}, { portal: 'FINANCE' }, ctx([role]))).resolves.toBe('settings');
    expect(slackAlertService.settings).toHaveBeenCalledWith('FINANCE');
  });

  it.each(['SUPER_ADMIN', 'COMMUNICATIONS_MANAGER', 'ONBOARDING_MANAGER'])('lets %s read Onboarding', async (role) => {
    await expect(Query.slackAlertSettings({}, { portal: 'ONBOARDING' }, ctx([role]))).resolves.toBe('settings');
    expect(slackAlertService.settings).toHaveBeenCalledWith('ONBOARDING');
  });

  it.each(['SUPER_ADMIN', 'COMMUNICATIONS_MANAGER', 'ALL_VENUES_ACCESS', 'ONBOARDING_MANAGER', 'CITY_ADMIN'])('lets %s read Venues', async (role) => {
    await expect(Query.slackAlertSettings({}, { portal: 'VENUES' }, ctx([role]))).resolves.toBe('settings');
    expect(slackAlertService.settings).toHaveBeenCalledWith('VENUES');
  });

  it.each([
    ['SUPPORT', 'FINANCE_MANAGER'],
    ['SUPPORT', 'USER'],
    ['FINANCE', 'SUPPORT_MANAGER'],
    ['FINANCE', 'TECH_MANAGER'],
    ['ONBOARDING', 'SUPPORT_MANAGER'],
    ['SUPPORT', 'ONBOARDING_MANAGER'],
    ['VENUES', 'SUPPORT_MANAGER'],
    ['VENUES', 'ALL_HOSTS_ACCESS'],
    ['SUPPORT', 'ALL_VENUES_ACCESS'],
  ] as const)('refuses %s to %s', (portal, role) => {
    expect(() => Query.slackAlertSettings({}, { portal }, ctx([role]))).toThrow(forbidden);
    expect(slackAlertService.settings).not.toHaveBeenCalled();
  });

  it('refuses a signed-out caller', () => {
    expect(() => Query.slackAlertSettings({}, { portal: 'SUPPORT' }, ctx(null))).toThrow();
    expect(slackAlertService.settings).not.toHaveBeenCalled();
  });
});

describe('delivery logs and summary', () => {
  it.each(['SUPER_ADMIN', 'COMMUNICATIONS_MANAGER'])('are open to %s', async (role) => {
    const query = { page: 1 };
    await expect(Query.slackAlertLogs({}, { query: query as never }, ctx([role]))).resolves.toBe('logs');
    expect(slackAlertService.logs).toHaveBeenCalledWith(query);
    await expect(Query.slackAlertLogSummary({}, {}, ctx([role]))).resolves.toBe('summary');
  });

  it.each(['SUPPORT_MANAGER', 'SUPPORT_USER', 'FINANCE_MANAGER', 'FINANCE_USER'])('are closed to %s', (role) => {
    expect(() => Query.slackAlertLogs({}, { query: null }, ctx([role]))).toThrow(forbidden);
    expect(() => Query.slackAlertLogSummary({}, {}, ctx([role]))).toThrow(forbidden);
    expect(slackAlertService.logs).not.toHaveBeenCalled();
    expect(slackAlertService.logSummary).not.toHaveBeenCalled();
  });
});

describe('updateSlackAlertRoutes and sendSlackAlertTest', () => {
  it.each([
    ['SUPPORT', 'SUPER_ADMIN'],
    ['SUPPORT', 'COMMUNICATIONS_MANAGER'],
    ['SUPPORT', 'SUPPORT_MANAGER'],
    ['SUPPORT', 'SUPPORT_USER'],
    ['FINANCE', 'SUPER_ADMIN'],
    ['FINANCE', 'COMMUNICATIONS_MANAGER'],
    ['FINANCE', 'FINANCE_MANAGER'],
    ['ONBOARDING', 'ONBOARDING_MANAGER'],
    ['VENUES', 'ALL_VENUES_ACCESS'],
    ['VENUES', 'COMMUNICATIONS_MANAGER'],
  ] as const)('lets %s be changed by %s, stamping the actor', async (portal, role) => {
    await expect(Mutation.updateSlackAlertRoutes({}, { portal, routes }, ctx([role]))).resolves.toBe('updated');
    expect(slackAlertService.update).toHaveBeenCalledWith(portal, routes, 'staff-7');
    await expect(Mutation.sendSlackAlertTest({}, { portal, event: 'X' }, ctx([role]))).resolves.toBe('tested');
    expect(slackAlertService.sendTest).toHaveBeenCalledWith(portal, 'X');
  });

  it.each([
    ['FINANCE', 'FINANCE_USER'],
    ['FINANCE', 'SUPPORT_MANAGER'],
    ['SUPPORT', 'FINANCE_MANAGER'],
    ['SUPPORT', 'USER'],
    ['ONBOARDING', 'FINANCE_MANAGER'],
    ['VENUES', 'FINANCE_MANAGER'],
    ['VENUES', 'USER'],
  ] as const)('refuses %s changes by %s', (portal, role) => {
    expect(() => Mutation.updateSlackAlertRoutes({}, { portal, routes }, ctx([role]))).toThrow(forbidden);
    expect(() => Mutation.sendSlackAlertTest({}, { portal, event: 'X' }, ctx([role]))).toThrow(forbidden);
    expect(slackAlertService.update).not.toHaveBeenCalled();
    expect(slackAlertService.sendTest).not.toHaveBeenCalled();
  });
});
