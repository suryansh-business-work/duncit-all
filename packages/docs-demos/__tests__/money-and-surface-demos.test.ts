import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { gstSetupDemo, venueTaxDemo } from '../src/demos/forms/gst-setup-demo';
import regexDemos from '../src/demos/regex';
import { floatingBarDemo } from '../src/demos/ui/FloatingBarDemo';
import { RowsAndChipsDemo } from '../src/demos/ui/RowsAndChipsDemo';
import { walletLedgerDemo } from '../src/demos/ui/WalletLedgerDemo';
import { recoveryAndMediaDemos } from '../src/demos/utils/recovery-and-media';
import type { PackageDemo } from '../src/types';

/** What the Tech portal's Package Documentation runs for the tax, wallet and surface demos. */
const run = (demo: PackageDemo, change: Record<string, unknown> = {}) =>
  demo.compute?.({ ...(demo.mock as object), ...change }) as Record<string, unknown>;

const draw = (demo: PackageDemo, change: Record<string, unknown> = {}) =>
  renderToStaticMarkup(demo.render?.({ ...(demo.mock as object), ...change }) as never);

const GST = gstSetupDemo as unknown as PackageDemo;
const TAX = venueTaxDemo as unknown as PackageDemo;

describe('GST and tax demos', () => {
  it('upper-cases the TAN and turns the typed rates into numbers', () => {
    const result = run(GST);
    expect(result['Business details']).toMatchObject({ tan: 'PNEA12345B', gstin: '' });
    expect(result.Rates).toMatchObject({ valid_slabs: [0, 5, 18, 40] });
    expect(result['Hotel premises']).toEqual({ tariff_threshold: 7500, restaurant_rate: 18 });
  });

  it('refuses a part percent on a restaurant order, naming the field', () => {
    const result = run(GST, {
      rates: { types: [{ type: 'RESTAURANT_ORDER', enabled: true, rate: '12.5' }], valid_slabs: '5' },
    });
    expect(result.Rates).toEqual(['types.0.rate — finance.gstSetup.validation.restaurantRate']);
  });

  it('sends a venue’s declaration, and nothing collected without a GSTIN', () => {
    expect(run(TAX).Sends).toEqual({
      tax_profile: {
        registration: 'REGISTERED',
        category: 'HOTEL',
        room_tariff: 9000,
        specified_premises_opted_in: false,
      },
    });
    expect(run(TAX, { hasGstin: false }).Sends).toMatchObject({ tax_profile: { registration: 'UNREGISTERED' } });
  });
});

describe('the payouts and boot splash demos', () => {
  it('accepts the sample TAN and refuses a short one', () => {
    const payouts = regexDemos.demos.find((demo) => demo.id === 'payouts') as PackageDemo;
    expect(run(payouts)['isTan(tan)']).toBe(true);
    expect(run(payouts, { tan: 'PNEA123' })['isTan(tan)']).toBe(false);
  });

  it('shows the fold art on an unfolded screen and the phone art on a phone', () => {
    const splash = recoveryAndMediaDemos.find((demo) => demo.id === 'splash-media') as PackageDemo;
    const mock = splash.mock as { phoneSplash: string; foldSplash: string };
    expect(run(splash).Shown).toBe(mock.foldSplash);
    expect(run(splash, { width: 360 }).Shown).toBe(mock.phoneSplash);
  });
});

describe('the surface demos', () => {
  it('puts the mock’s words on the floating bar’s action', () => {
    expect(draw(floatingBarDemo as unknown as PackageDemo, { action: 'Book a spot' })).toContain('Book a spot');
  });

  it('draws the pod rows with the collected amount, and a dash for no perks', () => {
    const mock = {
      pod_id: 'DUN-POD-1',
      venue: 'Play Arena',
      spots: '7 of 8 taken',
      total: 3150,
      perks: [],
      statuses: ['PENDING'],
    };
    const markup = renderToStaticMarkup(RowsAndChipsDemo({ mock }));
    expect(markup).toContain('DUN-POD-1');
    expect(markup).toContain('Play Arena');
    expect(markup).toContain('3,150');
    expect(markup).toContain('—');
  });

  it('draws the held money and the entry with its deductions and payout account', () => {
    const markup = draw(walletLedgerDemo as unknown as PackageDemo);
    expect(markup).toContain('Money on the way');
    expect(markup).toContain('UPI as***@upi');
    expect(markup).toContain('Duncit commission (10%)');
    expect(markup).toContain('Reference: rel_demo');
  });
});
