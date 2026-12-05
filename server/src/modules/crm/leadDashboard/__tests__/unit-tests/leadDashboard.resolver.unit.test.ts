import { GraphQLError } from 'graphql';
import type { GraphQLContext } from '@context';
import { leadDashboardResolvers } from '../../leadDashboard.resolver';
import { leadDashboardService } from '../../leadDashboard.service';

/** Only CRM staff read the Leads Dashboard; a missing input reads every lead. */

jest.mock('../../leadDashboard.service', () => ({ leadDashboardService: { dashboard: jest.fn() } }));
jest.mock('@middleware/rbac', () => ({
  requireRole: jest.fn((ctx: { user?: { roles: string[] } }, roles: string[]) => {
    if (!ctx.user?.roles.some((role) => roles.includes(role))) throw new GraphQLError('Forbidden', { extensions: { code: 'FORBIDDEN' } });
    return ctx.user;
  }),
}));

const dashboard = jest.mocked(leadDashboardService.dashboard);
const ctx = (roles: string[]) => ({ user: { id: 'u1', roles } }) as unknown as GraphQLContext;
const read = leadDashboardResolvers.Query.crmLeadsDashboard;

beforeEach(() => dashboard.mockReset());

it('reads every lead when no input is sent', async () => {
  dashboard.mockResolvedValueOnce({ grand_total: 3 } as never);
  await expect(read(null, {}, ctx(['CRM_MANAGER']))).resolves.toEqual({ grand_total: 3 });
  expect(dashboard).toHaveBeenCalledWith({});
});

it('passes the filters on', async () => {
  await read(null, { input: { city: 'Lucknow', priority: 'High' } }, ctx(['SUPER_ADMIN']));
  expect(dashboard).toHaveBeenCalledWith({ city: 'Lucknow', priority: 'High' });
});

it('refuses anyone who is not CRM staff, before reading', () => {
  expect(() => read(null, {}, ctx(['MEMBER']))).toThrow('Forbidden');
  expect(dashboard).not.toHaveBeenCalled();
});
