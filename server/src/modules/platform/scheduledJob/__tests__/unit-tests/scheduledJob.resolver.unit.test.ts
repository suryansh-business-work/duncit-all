import { makeContext } from '@test/harness';
import { scheduledJobResolvers } from '../../scheduledJob.resolver';
import { listScheduledJobs } from '../../scheduledJob.service';

jest.mock('../../scheduledJob.service', () => ({ listScheduledJobs: jest.fn() }));

const Q = scheduledJobResolvers.Query;

describe('scheduledJobs', () => {
  it.each([
    ['a tech manager', makeContext({ id: 'tech', roles: ['TECH_MANAGER'] })],
    ['a super admin', makeContext({ id: 'root', roles: ['SUPER_ADMIN'] })],
  ])('answers %s, every job unless failing_only is true', async (_label, ctx) => {
    jest.mocked(listScheduledJobs).mockResolvedValue([]);
    await expect(Q.scheduledJobs({}, {}, ctx)).resolves.toEqual([]);
    expect(listScheduledJobs).toHaveBeenLastCalledWith(false);
    await Q.scheduledJobs({}, { failing_only: null }, ctx);
    expect(listScheduledJobs).toHaveBeenLastCalledWith(false);
    await Q.scheduledJobs({}, { failing_only: true }, ctx);
    expect(listScheduledJobs).toHaveBeenLastCalledWith(true);
  });

  it.each([
    ['a tests manager', makeContext({ id: 't', roles: ['TESTS_MANAGER'] })],
    ['a member', makeContext({ id: 'u', roles: ['USER'] })],
    ['a caller who is not signed in', makeContext(null)],
  ])('refuses %s before reading anything', (_label, ctx) => {
    expect(() => Q.scheduledJobs({}, {}, ctx)).toThrow();
    expect(listScheduledJobs).not.toHaveBeenCalled();
  });
});
