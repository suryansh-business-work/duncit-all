/**
 * Who may do what with plan requests. The form is public but a signed-out
 * caller must pass the captcha before the service sees anything; the list,
 * the counts and the status change belong to the Venues console's own
 * audience, and a status change is stamped with the signed-in user's id.
 */
import type { GraphQLContext } from '@context';

jest.mock('@modules/platform/captcha/captcha.service', () => ({ assertCaptcha: jest.fn() }));
jest.mock('../../venuePlanRequest.service', () => ({
  venuePlanRequestService: {
    submit: jest.fn().mockResolvedValue({ ok: true, message: null }),
    table: jest.fn().mockResolvedValue('table'),
    summary: jest.fn().mockResolvedValue('summary'),
    setStatus: jest.fn().mockResolvedValue('moved'),
  },
}));

import { assertCaptcha } from '@modules/platform/captcha/captcha.service';
import { venuePlanRequestResolvers } from '../../venuePlanRequest.resolver';
import { venuePlanRequestService } from '../../venuePlanRequest.service';

const ctx = (roles: string[] | null): GraphQLContext => ({ user: roles ? { id: 'staff-7', roles } : null }) as unknown as GraphQLContext;
const coded = (code: string) => expect.objectContaining({ extensions: expect.objectContaining({ code }) });

const { Query, Mutation } = venuePlanRequestResolvers;
const REQUEST = { plan: 'SMART', name: 'Asha', email: 'asha@brewlab.in', phone_extension: '+91', phone_number: '9876543210', description: 'A cafe in Lucknow' };
const VENUES_TEAM = ['SUPER_ADMIN', 'CITY_ADMIN', 'ZONAL_ADMIN', 'ONBOARDING_MANAGER', 'ALL_VENUES_ACCESS'];

beforeEach(() => jest.clearAllMocks());

describe('submitVenuePlanRequest', () => {
  it('asks a signed-out visitor for the human check first', () => {
    expect(() => Mutation.submitVenuePlanRequest({}, { input: REQUEST }, ctx(null))).toThrow(coded('CAPTCHA_REQUIRED'));
    expect(venuePlanRequestService.submit).not.toHaveBeenCalled();
  });

  it('checks the captcha answer, then hands the whole input to the service', async () => {
    const input = { ...REQUEST, captcha_token: 'tok-1', captcha_answer: 'AB12C' };
    await expect(Mutation.submitVenuePlanRequest({}, { input }, ctx(null))).resolves.toEqual({ ok: true, message: null });
    expect(assertCaptcha).toHaveBeenCalledWith('tok-1', 'AB12C');
    expect(venuePlanRequestService.submit).toHaveBeenCalledWith(input);
  });

  it('stops at a wrong captcha answer', () => {
    jest.mocked(assertCaptcha).mockImplementationOnce(() => {
      throw new Error('That answer is not right');
    });
    expect(() => Mutation.submitVenuePlanRequest({}, { input: { ...REQUEST, captcha_token: 'tok-1', captcha_answer: 'x' } }, ctx(null))).toThrow(
      'That answer is not right'
    );
    expect(venuePlanRequestService.submit).not.toHaveBeenCalled();
  });

  it('skips the captcha for a signed-in person', async () => {
    await Mutation.submitVenuePlanRequest({}, { input: REQUEST }, ctx(['USER']));
    expect(assertCaptcha).not.toHaveBeenCalled();
    expect(venuePlanRequestService.submit).toHaveBeenCalledWith(REQUEST);
  });
});

describe('the Venues console operations', () => {
  it.each(VENUES_TEAM)('let %s read the list and the counts and move a request', async (role) => {
    const query = { page: 1 };
    await expect(Query.venuePlanRequestsTable({}, { query: query as never }, ctx([role]))).resolves.toBe('table');
    expect(venuePlanRequestService.table).toHaveBeenCalledWith(query);
    await expect(Query.venuePlanRequestSummary({}, {}, ctx([role]))).resolves.toBe('summary');
    const input = { id: 'r1', status: 'CONTACTED' };
    await expect(Mutation.setVenuePlanRequestStatus({}, { input }, ctx([role]))).resolves.toBe('moved');
    expect(venuePlanRequestService.setStatus).toHaveBeenCalledWith(input, 'staff-7');
  });

  it.each(['USER', 'ALL_HOSTS_ACCESS', 'SUPPORT_MANAGER', 'FINANCE_MANAGER'])('refuse %s', (role) => {
    expect(() => Query.venuePlanRequestsTable({}, { query: null }, ctx([role]))).toThrow(coded('FORBIDDEN'));
    expect(() => Query.venuePlanRequestSummary({}, {}, ctx([role]))).toThrow(coded('FORBIDDEN'));
    expect(() => Mutation.setVenuePlanRequestStatus({}, { input: { id: 'r1', status: 'NEW' } }, ctx([role]))).toThrow(coded('FORBIDDEN'));
    expect(venuePlanRequestService.table).not.toHaveBeenCalled();
    expect(venuePlanRequestService.summary).not.toHaveBeenCalled();
    expect(venuePlanRequestService.setStatus).not.toHaveBeenCalled();
  });

  it('refuse a signed-out caller', () => {
    expect(() => Query.venuePlanRequestsTable({}, { query: null }, ctx(null))).toThrow(coded('UNAUTHENTICATED'));
    expect(() => Mutation.setVenuePlanRequestStatus({}, { input: { id: 'r1', status: 'NEW' } }, ctx(null))).toThrow(coded('UNAUTHENTICATED'));
  });
});
