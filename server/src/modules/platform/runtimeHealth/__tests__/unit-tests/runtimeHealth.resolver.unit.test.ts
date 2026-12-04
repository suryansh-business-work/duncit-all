import { makeContext } from '@test/harness';
import { runtimeHealthResolvers } from '../../runtimeHealth.resolver';
import { runtimeHealthService } from '../../runtimeHealth.service';

jest.mock('../../runtimeHealth.service', () => ({
  runtimeHealthService: { overview: jest.fn(), routeErrors: jest.fn() },
}));

const Q = runtimeHealthResolvers.Query;
const tech = makeContext({ id: 'tech', roles: ['TECH_MANAGER'] });
const root = makeContext({ id: 'root', roles: ['SUPER_ADMIN'] });

describe('runtimeHealthOverview', () => {
  it.each([['a tech manager', tech], ['a super admin', root]])('answers %s with the window asked for', (_label, ctx) => {
    jest.mocked(runtimeHealthService.overview).mockReturnValue('overview' as never);
    expect(Q.runtimeHealthOverview({}, { hours: 6 }, ctx)).toBe('overview');
    expect(runtimeHealthService.overview).toHaveBeenCalledWith(6);
  });

  it.each([
    ['a tests manager', makeContext({ id: 't', roles: ['TESTS_MANAGER'] })],
    ['a member', makeContext({ id: 'u', roles: ['USER'] })],
  ])('refuses %s', (_label, ctx) => {
    expect(() => Q.runtimeHealthOverview({}, {}, ctx)).toThrow('Access Denied');
    expect(runtimeHealthService.overview).not.toHaveBeenCalled();
  });

  it('refuses a caller who is not signed in', () => {
    expect(() => Q.runtimeHealthOverview({}, {}, makeContext(null))).toThrow();
    expect(runtimeHealthService.overview).not.toHaveBeenCalled();
  });
});

describe('runtimeHealthRouteErrors', () => {
  it('forwards source, page and hours for a tech manager', () => {
    jest.mocked(runtimeHealthService.routeErrors).mockReturnValue('samples' as never);
    expect(Q.runtimeHealthRouteErrors({}, { source: 'mWeb', page: '/pods/:id', hours: 12 }, tech)).toBe('samples');
    expect(runtimeHealthService.routeErrors).toHaveBeenCalledWith('mWeb', '/pods/:id', 12);
  });

  it('refuses anyone else', () => {
    const member = makeContext({ id: 'u', roles: ['USER'] });
    expect(() => Q.runtimeHealthRouteErrors({}, { source: 'mWeb', page: '/' }, member)).toThrow('Access Denied');
    expect(runtimeHealthService.routeErrors).not.toHaveBeenCalled();
  });
});
