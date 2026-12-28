import * as seed from '../../membership.seed';

/** The seeded plans are shown to members once memberships are switched on, so they may claim only what is true. */
describe('the seeded membership plans', () => {
  const text = JSON.stringify(Object.values(seed).filter((value) => typeof value === 'object'));

  it('calls no plan the most popular: nobody has bought one yet', () => {
    expect(seed.DEFAULT_MEMBERSHIP_PLANS.length).toBeGreaterThan(0);
    expect(seed.DEFAULT_MEMBERSHIP_PLANS.map((plan) => plan.badge_label).join(' ')).not.toMatch(/popular/i);
  });

  it('sells no relief from a booking fee, because no booking has one', () => {
    expect(text).not.toMatch(/convenience fee|booking fee/i);
  });
});
