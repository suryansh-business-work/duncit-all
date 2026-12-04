import { LOGS_READER, TESTS_MANAGER } from '@middleware/rbac';
import { makeContext } from '@test/harness';
import { signozResolvers } from '../../signoz.resolver';
import { signozService } from '../../signoz.service';

jest.mock('../../signoz.service', () => ({
  signozService: { status: jest.fn(), logs: jest.fn(), summary: jest.fn(), dashboards: jest.fn() },
}));

type Resolver = (parent: unknown, args: unknown, ctx: unknown) => unknown;
const Q = signozResolvers.Query as unknown as Record<string, Resolver>;
const svc = signozService as unknown as Record<string, jest.Mock>;

const CASES: Array<[string, string, unknown, unknown[]]> = [
  ['signozStatus', 'status', {}, []],
  ['signozLogs', 'logs', { input: { surface: 'crm', limit: 5 } }, [{ surface: 'crm', limit: 5 }]],
  ['signozSummary', 'summary', { input: { level: 'ERROR' } }, [{ level: 'ERROR' }]],
  ['signozDashboards', 'dashboards', {}, []],
];

beforeEach(() => jest.clearAllMocks());

describe.each(['SUPER_ADMIN', 'TECH_MANAGER', TESTS_MANAGER, LOGS_READER])('a %s', (role) => {
  const ctx = makeContext({ id: 'staff', roles: [role] });

  it.each(CASES)('reads %s', (query, method, args, expected) => {
    svc[method].mockReturnValue('answer');
    expect(Q[query]({}, args, ctx)).toBe('answer');
    expect(svc[method]).toHaveBeenCalledWith(...expected);
  });
});

describe.each([
  ['a member', makeContext({ id: 'u', roles: ['USER'] })],
  ['a marketing manager', makeContext({ id: 'm', roles: ['MARKETING_MANAGER'] })],
])('%s', (_who, ctx) => {
  it.each(CASES)('may not read %s', (query, method, args) => {
    expect(() => Q[query]({}, args, ctx)).toThrow();
    expect(svc[method]).not.toHaveBeenCalled();
  });
});

it('refuses a signed-out caller', () => {
  expect(() => Q.signozLogs({}, {}, makeContext(null))).toThrow();
  expect(svc.logs).not.toHaveBeenCalled();
});
