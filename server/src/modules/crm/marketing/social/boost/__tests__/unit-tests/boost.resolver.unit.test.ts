/** Who may look, who may spend, and what the service is handed. The service is faked. */
import type { GraphQLContext } from '@context';
import { BOOST_SPEND_ROLES, socialBoostResolvers } from '../../boost.resolver';
import { socialBoostService } from '../../boost.service';

jest.mock('../../boost.service', () => ({
  socialBoostService: {
    setup: jest.fn(),
    posts: jest.fn(),
    cities: jest.fn(),
    table: jest.fn(),
    get: jest.fn(),
    create: jest.fn(),
    start: jest.fn(),
    pause: jest.fn(),
  },
}));

const as = (...roles: string[]) =>
  ({ user: { id: 'u1', email: null, roles, assigned_city: null, assigned_zones: [] } }) as unknown as GraphQLContext;
const Q = socialBoostResolvers.Query;
const M = socialBoostResolvers.Mutation;

it('lets only a super admin or marketing manager spend', () => {
  expect(BOOST_SPEND_ROLES).toEqual(['SUPER_ADMIN', 'MARKETING_MANAGER']);
  for (const role of ['MARKETING_EDITOR', 'CITY_ADMIN', 'USER']) {
    expect(() => M.createSocialBoost({}, { input: {} }, as(role))).toThrow(/access denied/i);
    expect(() => M.startSocialBoost({}, { id: 'b1' }, as(role))).toThrow(/access denied/i);
  }
  expect(socialBoostService.create).not.toHaveBeenCalled();
  expect(socialBoostService.start).not.toHaveBeenCalled();
});

it('hands a manager’s create and start to the service with who did it', () => {
  M.createSocialBoost({}, { input: { days: 1 } }, as('MARKETING_MANAGER'));
  M.startSocialBoost({}, { id: 'b1' }, as('SUPER_ADMIN'));
  expect(socialBoostService.create).toHaveBeenCalledWith({ days: 1 }, 'u1');
  expect(socialBoostService.start).toHaveBeenCalledWith('b1', 'u1');
});

it('lets an editor read and pause', () => {
  const ctx = as('MARKETING_EDITOR');
  Q.socialBoostSetup({}, {}, ctx);
  Q.socialBoostablePosts({}, {}, ctx);
  Q.socialBoostCities({}, { q: 'Gha' }, ctx);
  Q.socialBoostsTable({}, { query: { page: 2 } }, ctx);
  Q.socialBoost({}, { id: 'b1' }, ctx);
  Q.socialBoost({}, { id: 'b1', refresh: true }, ctx);
  M.pauseSocialBoost({}, { id: 'b1' }, ctx);
  expect(socialBoostService.cities).toHaveBeenCalledWith('Gha');
  expect(socialBoostService.table).toHaveBeenCalledWith({ page: 2 });
  expect(socialBoostService.get).toHaveBeenNthCalledWith(1, 'b1', false);
  expect(socialBoostService.get).toHaveBeenNthCalledWith(2, 'b1', true);
  expect(socialBoostService.pause).toHaveBeenCalledWith('b1', 'u1');
});

it('keeps members and strangers out of every read', () => {
  for (const ctx of [as('USER'), { user: null } as unknown as GraphQLContext]) {
    expect(() => Q.socialBoostSetup({}, {}, ctx)).toThrow();
    expect(() => Q.socialBoostablePosts({}, {}, ctx)).toThrow();
    expect(() => Q.socialBoostCities({}, { q: 'a' }, ctx)).toThrow();
    expect(() => Q.socialBoostsTable({}, {}, ctx)).toThrow();
    expect(() => Q.socialBoost({}, { id: 'b1' }, ctx)).toThrow();
    expect(() => M.pauseSocialBoost({}, { id: 'b1' }, ctx)).toThrow();
  }
});
