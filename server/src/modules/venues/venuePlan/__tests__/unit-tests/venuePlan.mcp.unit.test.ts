/** What an AI may do with venue plans: read them, ask before changing a price, and never touch the money. */
import { deniedReason } from '@microservices/mcp/catalog/denylist';
import { needsConfirmation } from '@microservices/mcp/catalog/risk';

describe('venue plans over MCP', () => {
  it('asks the user before a price changes for every venue', () => {
    expect(needsConfirmation('MUTATION', 'updateVenuePlanPrice')).toBe(true);
    expect(needsConfirmation('QUERY', 'venuePlans')).toBe(false);
  });

  it.each(['startVenuePlanPurchase', 'confirmVenuePlanPurchase', 'recordVenuePlanPayment'])('keeps %s for a person', (field) => {
    expect(deniedReason(field)).toEqual(expect.any(String));
  });

  it('leaves the plan, its payments and its usage readable', () => {
    for (const field of ['venuePlanStatus', 'venuePlanPurchases', 'venuePlanUsage']) expect(deniedReason(field)).toBeNull();
  });
});
