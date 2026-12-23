import { describe, expect, it } from 'vitest';
import {
  VENUE_PLAN_FALLBACK,
  VENUE_PLAN_GROUPS,
  VENUE_PLAN_KEYS,
  canFinishCounter,
  canRecordVenuePlanPayment,
  isFeatureComingSoon,
  planForFlag,
  planHasFeature,
  planOwnFeatures,
  resolveVenuePlans,
  venuePlanChoice,
  venuePlanRank,
  venuePlanRupees,
  venuePosLink,
  type VenuePlanFeature,
} from '../src/venue-plans';
import { VENUE_SMART_FLAGS } from '../src/venue-smart-flags';
import { VENUE_PLANS_BUNDLE } from '../../i18n/src/bundles/venue-plans';

const FEATURES = VENUE_PLAN_GROUPS.flatMap((group) => group.features);
const feature = (key: string): VenuePlanFeature => {
  const found = FEATURES.find((row) => row.key === key);
  if (!found) throw new Error(`no feature ${key}`);
  return found;
};

describe('the pricing table', () => {
  it('sells every Venue Smart switch in exactly one plan', () => {
    const sold = new Set(FEATURES.flatMap((row) => (row.flag ? [row.flag] : [])));
    expect([...sold].sort()).toEqual(Object.values(VENUE_SMART_FLAGS).sort());
    for (const flag of sold) {
      expect(new Set(FEATURES.filter((row) => row.flag === flag).map((row) => row.from)).size).toBe(1);
    }
  });

  it('lists a feature once, and has words for each feature, group and plan', () => {
    expect(new Set(FEATURES.map((row) => row.key)).size).toBe(FEATURES.length);
    const copy = VENUE_PLANS_BUNDLE.venuePlans as Record<string, Record<string, unknown>>;
    expect(Object.keys(copy.features)).toEqual(FEATURES.map((row) => row.key));
    expect(Object.keys(copy.groups)).toEqual(VENUE_PLAN_GROUPS.map((group) => group.key));
    expect(Object.keys(copy.plans)).toEqual([...VENUE_PLAN_KEYS]);
  });

  it('gives each plan everything the plan below it has', () => {
    expect(planHasFeature('FREE', feature('qrOrders'))).toBe(true);
    expect(planHasFeature('AI_SMART_PLUS', feature('qrOrders'))).toBe(true);
    expect(planHasFeature('BASIC', feature('pos'))).toBe(false);
    expect(planHasFeature('SMART', feature('pos'))).toBe(true);
    expect(planHasFeature('SMART', feature('footfall'))).toBe(false);
    expect(venuePlanRank('AI_SMART_PLUS')).toBe(3);
  });

  it('puts the old Venue Kit in Smart, on no switch', () => {
    const kit = VENUE_PLAN_GROUPS.find((group) => group.key === 'kit')?.features ?? [];
    expect(kit.map((row) => [row.key, row.from, row.flag])).toEqual([
      ['tableLabels', 'SMART', undefined],
      ['counterStandee', 'SMART', undefined],
      ['giftCards', 'SMART', undefined],
    ]);
  });

  it('lists on a card only what the plan adds', () => {
    expect(planOwnFeatures('BASIC').map((row) => row.key)).toEqual(['tables', 'tableQr', 'callStaff', 'staffTasks']);
    expect(planOwnFeatures('AI_SMART_PLUS').map((row) => row.key)).toEqual([
      'phoneCameras',
      'networkCameras',
      'footfall',
      'tableMonitoring',
      'reviewQr',
      'googleProfile',
      'feedbackInsights',
      'complaints',
      'aiReplies',
      'mcp',
    ]);
  });

  it('sells the AI assistant (MCP) connection in AI Smart Plus, on its own switch', () => {
    const ai = VENUE_PLAN_GROUPS.find((group) => group.key === 'ai')?.features ?? [];
    expect(ai.map((row) => [row.key, row.from, row.flag])).toEqual([['mcp', 'AI_SMART_PLUS', VENUE_SMART_FLAGS.MCP]]);
    expect(planForFlag('venue_smart_mcp')).toBe('AI_SMART_PLUS');
    expect(planHasFeature('SMART', feature('mcp'))).toBe(false);
    expect(isFeatureComingSoon(feature('mcp'), [VENUE_SMART_FLAGS.REPUTATION])).toBe(true);
    expect(isFeatureComingSoon(feature('mcp'), [VENUE_SMART_FLAGS.MCP])).toBe(false);
  });

  it('sells Reviews & ratings in AI Smart Plus, with AI replies on their own switch', () => {
    const reviews = VENUE_PLAN_GROUPS.find((group) => group.key === 'reviews')?.features ?? [];
    expect(reviews.map((row) => [row.key, row.from, row.flag])).toEqual([
      ['reviewQr', 'AI_SMART_PLUS', VENUE_SMART_FLAGS.REPUTATION],
      ['googleProfile', 'AI_SMART_PLUS', VENUE_SMART_FLAGS.REPUTATION],
      ['feedbackInsights', 'AI_SMART_PLUS', VENUE_SMART_FLAGS.REPUTATION],
      ['complaints', 'AI_SMART_PLUS', VENUE_SMART_FLAGS.REPUTATION],
      ['aiReplies', 'AI_SMART_PLUS', VENUE_SMART_FLAGS.REPUTATION_AI],
    ]);
    expect(planForFlag(VENUE_SMART_FLAGS.REPUTATION_AI)).toBe('AI_SMART_PLUS');
  });
});

describe('planForFlag', () => {
  it('names the cheapest plan with the feature, and nothing for a switch no plan sells', () => {
    expect(planForFlag(VENUE_SMART_FLAGS.STAFF_TASKS)).toBe('BASIC');
    expect(planForFlag(VENUE_SMART_FLAGS.POS)).toBe('SMART');
    expect(planForFlag('is_product_visible')).toBeNull();
  });
});

describe('isFeatureComingSoon', () => {
  it('waits only for a switch that is still off', () => {
    expect(isFeatureComingSoon(feature('pos'), [])).toBe(true);
    expect(isFeatureComingSoon(feature('pos'), [VENUE_SMART_FLAGS.POS])).toBe(false);
    expect(isFeatureComingSoon(feature('foodMenu'), [])).toBe(false);
  });
});

describe('resolveVenuePlans', () => {
  it('shows the launch prices, with nothing for sale but Free, when the API gave nothing', () => {
    expect(resolveVenuePlans(null)).toEqual(VENUE_PLAN_FALLBACK);
    expect(resolveVenuePlans(undefined).map((row) => [row.plan, row.annual_price_paise, row.on_sale])).toEqual([
      ['FREE', 0, true],
      ['BASIC', 499_900, false],
      ['SMART', 999_900, false],
      ['AI_SMART_PLUS', 1_999_900, false],
    ]);
  });

  it('takes what the API sent, in plan order, and drops a plan it does not know', () => {
    const smart = { plan: 'SMART' as const, annual_price_paise: 1_199_900, gst_pct: 18, live_features: ['venue_smart_pos'], on_sale: true };
    const rows = resolveVenuePlans([{ plan: 'GOLD', annual_price_paise: 1 } as never, smart]);
    expect(rows.map((row) => row.plan)).toEqual([...VENUE_PLAN_KEYS]);
    expect(rows[2]).toEqual(smart);
  });

  it('keeps the fallback row for a plan that came without a usable price', () => {
    expect(resolveVenuePlans([{ plan: 'BASIC', annual_price_paise: Number.NaN, on_sale: true }])[1]).toEqual(VENUE_PLAN_FALLBACK[1]);
    expect(resolveVenuePlans([{ plan: 'BASIC' }])[1]).toEqual(VENUE_PLAN_FALLBACK[1]);
  });
});

describe('venuePlanRupees', () => {
  it('prints whole rupees from paise', () => {
    expect(venuePlanRupees(1_999_900)).toBe('₹19,999');
    expect(venuePlanRupees(0)).toBe('₹0');
  });
});

describe('venuePlanChoice', () => {
  const basic = { plan: 'BASIC' as const, on_sale: true };

  it('offers a plan above the one held, in the words that fit', () => {
    expect(venuePlanChoice(basic, { plan: 'FREE' })).toBe('BUY');
    expect(venuePlanChoice({ plan: 'SMART', on_sale: true }, { plan: 'BASIC', days_left: 200 })).toBe('UPGRADE');
  });

  it('sells no plan before one of its own features is live', () => {
    expect(venuePlanChoice({ plan: 'SMART', on_sale: false }, { plan: 'BASIC', days_left: 20 })).toBe('COMING_SOON');
  });

  it('renews the plan held only in its last 60 days', () => {
    expect(venuePlanChoice(basic, { plan: 'BASIC', days_left: 61 })).toBe('CURRENT');
    expect(venuePlanChoice(basic, { plan: 'BASIC', days_left: 60 })).toBe('RENEW');
    expect(venuePlanChoice({ plan: 'BASIC', on_sale: false }, { plan: 'BASIC', days_left: 5 })).toBe('CURRENT');
    expect(venuePlanChoice({ plan: 'FREE', on_sale: true }, { plan: 'FREE', days_left: null })).toBe('CURRENT');
  });

  it('offers nothing below the plan held', () => {
    expect(venuePlanChoice(basic, { plan: 'SMART', days_left: 10 })).toBe('INCLUDED');
  });
});

describe('canFinishCounter', () => {
  const { POS, TABLES } = VENUE_SMART_FLAGS;
  it('opens a counter whose plan ended, and nothing else', () => {
    expect(canFinishCounter({ status: 'EXPIRED', last_plan: 'SMART' }, [POS])).toBe(true);
    expect(canFinishCounter({ status: 'EXPIRED', last_plan: 'AI_SMART_PLUS' }, [POS])).toBe(true);
    expect(canFinishCounter({ status: 'EXPIRED', last_plan: 'SMART' }, [TABLES])).toBe(false);
  });

  it('stays shut for a venue that never had the counter', () => {
    expect(canFinishCounter({ status: 'EXPIRED', last_plan: 'BASIC' }, [POS])).toBe(false);
    expect(canFinishCounter({ status: 'EXPIRED', last_plan: null }, [POS])).toBe(false);
    expect(canFinishCounter({ status: 'FREE' }, [POS])).toBe(false);
  });
});

describe('canRecordVenuePlanPayment', () => {
  it('keeps money to the platform admins and the onboarding manager', () => {
    expect(canRecordVenuePlanPayment(['USER', 'ONBOARDING_MANAGER'])).toBe(true);
    expect(canRecordVenuePlanPayment(['ALL_VENUES_ACCESS'])).toBe(false);
    expect(canRecordVenuePlanPayment(null)).toBe(false);
    expect(canRecordVenuePlanPayment(undefined)).toBe(false);
  });
});

describe('venuePosLink', () => {
  it('opens the counter on one venue', () => {
    expect(venuePosLink('https://partners-app.duncit.com', 'a b')).toBe('https://partners-app.duncit.com/venues/smart/pos?venue=a%20b');
  });
});
