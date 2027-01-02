import { newsletterService } from '../../newsletter.service';
import { newsletterResolvers } from '../../newsletter.resolver';
import { makeContext } from '@test/harness';

describe('newsletter unit', () => {
  it('rejects an invalid email', async () => {
    await expect(newsletterService.subscribe({ email: 'not-an-email' })).rejects.toThrow(/invalid email/i);
  });

  it('newsletterSubscribers query is gated to admin roles', () => {
    expect(() =>
      (newsletterResolvers.Query as any).newsletterSubscribers({}, {}, makeContext({ roles: ['USER'] }))
    ).toThrow(/access denied/i);
  });

  it('opens the pet store list to its own admins only', () => {
    const storeTable = jest.spyOn(newsletterService, 'storeTable').mockResolvedValue({ rows: [], total: 0, page: 1, page_size: 25 });
    const ask = (roles: string[]) =>
      (newsletterResolvers.Query as any).storeNewsletterSubscribersTable({}, { query: { search: 'asha' } }, makeContext({ roles }));
    // A website manager reads the whole list on their own console, not the store's.
    expect(() => ask(['USER'])).toThrow(/access denied/i);
    expect(() => ask(['WEBSITE_MANAGER'])).toThrow(/access denied/i);
    expect(storeTable).not.toHaveBeenCalled();
    ask(['ECOMM_STORE_MANAGER']);
    expect(storeTable).toHaveBeenCalledWith({ search: 'asha' });
    storeTable.mockRestore();
  });
});
