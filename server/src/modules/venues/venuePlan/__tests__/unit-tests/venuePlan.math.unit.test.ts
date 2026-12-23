/** Which features a plan holds, what a plan costs today, and the dates a payment leaves a venue with. */
import { VENUE_SMART_FLAG } from '@modules/platform/settings/featureFlagKeys';
import { VENUE_PLANS, planFeatures, planForFeature } from '../../venuePlan.constants';
import { planMove, quotePlan, runningTerm, termAfter, type HeldTerm } from '../../venuePlan.math';

const at = (iso: string) => new Date(iso);
const NOW = at('2027-01-01T00:00:00.000Z');

const held = (plan: HeldTerm['plan'], from: string, to: string, value_paise: number): HeldTerm => ({
  plan,
  starts_at: at(from),
  ends_at: at(to),
  value_paise,
});

/** A Basic year bought on 1 July 2026, so 181 of its 365 days are left on 1 January 2027. */
const BASIC = held('BASIC', '2026-07-01T00:00:00.000Z', '2027-07-01T00:00:00.000Z', 499_900);

describe('what each plan holds', () => {
  it('gives each plan everything the one below it has, and the top plan every Venue Smart feature', () => {
    for (const [index, plan] of VENUE_PLANS.entries()) {
      const below = index === 0 ? [] : planFeatures(VENUE_PLANS[index - 1]);
      expect(planFeatures(plan)).toEqual(expect.arrayContaining(below));
    }
    expect(planFeatures('FREE')).toEqual([]);
    expect([...planFeatures('AI_SMART_PLUS')].sort()).toEqual(Object.values(VENUE_SMART_FLAG).sort());
  });

  it('names the cheapest plan with a feature, and none for a feature nobody sells', () => {
    expect(planForFeature(VENUE_SMART_FLAG.TABLE_QR)).toBe('BASIC');
    expect(planForFeature(VENUE_SMART_FLAG.POS)).toBe('SMART');
    expect(planForFeature(VENUE_SMART_FLAG.FOOTFALL)).toBe('AI_SMART_PLUS');
    expect(planForFeature(VENUE_SMART_FLAG.REPUTATION)).toBe('AI_SMART_PLUS');
    expect(planForFeature(VENUE_SMART_FLAG.REPUTATION_AI)).toBe('AI_SMART_PLUS');
    expect(planForFeature(VENUE_SMART_FLAG.MCP)).toBe('AI_SMART_PLUS');
    expect(planFeatures('SMART')).not.toContain(VENUE_SMART_FLAG.MCP);
    expect(planFeatures('SMART')).not.toContain(VENUE_SMART_FLAG.REPUTATION);
    expect(planForFeature('studio_venue_pods')).toBeNull();
  });
});

describe('the running term', () => {
  it('is nothing for a venue with no row, on Free, with no dates, or whose plan has ended', () => {
    expect(runningTerm(null, NOW)).toBeNull();
    expect(runningTerm({ ...BASIC, plan: 'FREE' }, NOW)).toBeNull();
    expect(runningTerm({ ...BASIC, starts_at: null }, NOW)).toBeNull();
    expect(runningTerm({ ...BASIC, ends_at: null }, NOW)).toBeNull();
    expect(runningTerm(BASIC, at('2027-07-01T00:00:00.000Z'))).toBeNull();
  });

  it('runs until the moment it ends', () => {
    expect(runningTerm(BASIC, at('2027-06-30T23:59:59.999Z'))).toMatchObject({ plan: 'BASIC' });
  });
});

describe('what can be bought', () => {
  it('lets a venue without a plan buy any, and one with a plan move up but not down', () => {
    expect(planMove(null, 'SMART', NOW)).toBe('BUY');
    expect(planMove(BASIC, 'SMART', NOW)).toBe('UPGRADE');
    expect(planMove({ ...BASIC, plan: 'SMART' }, 'BASIC', NOW)).toBe('COVERED');
  });

  it('opens renewal exactly 60 days before the end', () => {
    expect(planMove(BASIC, 'BASIC', at('2027-05-01T23:59:59.999Z'))).toBe('RENEW_LATER');
    expect(planMove(BASIC, 'BASIC', at('2027-05-02T00:00:00.000Z'))).toBe('RENEW');
  });
});

describe('the bill', () => {
  it('is the price alone while Duncit charges no GST, and the price plus GST once it does', () => {
    expect(quotePlan(null, 'BASIC', 499_900, 0, NOW)).toEqual({ price_paise: 499_900, credit_paise: 0, gst_pct: 0, gst_paise: 0, total_paise: 499_900 });
    expect(quotePlan(null, 'BASIC', 499_900, 18, NOW)).toMatchObject({ gst_paise: 89_982, total_paise: 589_882 });
  });

  it('takes the unused days of the running plan off an upgrade, before GST', () => {
    const credit = Math.floor((499_900 * 181) / 365);
    expect(quotePlan(BASIC, 'SMART', 999_900, 18, NOW)).toEqual({
      price_paise: 999_900,
      credit_paise: credit,
      gst_pct: 18,
      gst_paise: Math.round((999_900 - credit) * 0.18),
      total_paise: 999_900 - credit + Math.round((999_900 - credit) * 0.18),
    });
  });

  it('never credits more than the new price, and credits nothing on a renewal', () => {
    expect(quotePlan({ ...BASIC, value_paise: 9_000_000 }, 'SMART', 999_900, 18, NOW)).toMatchObject({ credit_paise: 999_900, gst_paise: 0, total_paise: 0 });
    expect(quotePlan(BASIC, 'BASIC', 499_900, 0, at('2027-06-01T00:00:00.000Z'))).toMatchObject({ credit_paise: 0, total_paise: 499_900 });
  });
});

describe('the term after a payment', () => {
  it('starts a year now for a new plan, and for an upgrade', () => {
    const year = { starts_at: NOW, ends_at: at('2028-01-01T00:00:00.000Z') };
    expect(termAfter(null, 'BASIC', 499_900, NOW)).toEqual({ plan: 'BASIC', value_paise: 499_900, ...year });
    expect(termAfter(BASIC, 'SMART', 999_900, NOW)).toEqual({ plan: 'SMART', value_paise: 999_900, ...year });
  });

  it('adds the renewal year after the current end, so no paid day is lost', () => {
    expect(termAfter(BASIC, 'BASIC', 550_000, at('2027-06-01T00:00:00.000Z'))).toEqual({
      plan: 'BASIC',
      starts_at: BASIC.starts_at,
      ends_at: at('2028-07-01T00:00:00.000Z'),
      value_paise: 1_049_900,
    });
  });

  it('starts again from today when the same plan had already ended', () => {
    const late = at('2027-08-01T00:00:00.000Z');
    expect(termAfter(BASIC, 'BASIC', 499_900, late)).toMatchObject({ starts_at: late, value_paise: 499_900 });
  });

  it('never replaces a higher plan with a lower one', () => {
    expect(termAfter({ ...BASIC, plan: 'SMART' }, 'BASIC', 499_900, NOW)).toBeNull();
  });
});
