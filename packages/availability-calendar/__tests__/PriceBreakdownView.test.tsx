import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import PriceBreakdownView from '../src/pricing/preview/PriceBreakdownView';
import type { PriceBreakdown } from '../src/pricing/types';
import { makeBreakdown } from './pricing-fixtures';

const line = (id: string) => {
  const row = screen.getByTestId(`price-line-${id}`);
  const [label, amount] = Array.from(row.children).map((el) => el.textContent);
  return { label, amount };
};
const lineIds = () =>
  Array.from(within(screen.getByTestId('price-breakdown')).queryAllByTestId(/^price-line-/)).map((el) =>
    el.getAttribute('data-testid')?.replace('price-line-', ''),
  );

describe('PriceBreakdownView', () => {
  it('draws every line of a full quote in order, with Duncit’s fee on top of what the venue receives', () => {
    const breakdown = makeBreakdown({
      rules: [
        { type: 'WEEKDAY_SURCHARGE', label: 'Weekend', mode: 'PERCENT', value: 20, amount: 1200 },
        { type: 'DATE_RANGE', label: 'Off season', mode: 'FLAT', value: -500, amount: -500 },
      ],
      rules_total: 700,
      cleaning_fee: 500,
      pet_fee: 250,
      venue_price: 7450,
      gst_pct: 18,
      taxes: 1341,
      venue_payout: 8791,
      platform_fee_pct: 10,
      platform_fee: 745,
      total: 9536,
      deposit: 2000,
    });
    render(<PriceBreakdownView breakdown={breakdown} />);

    expect(lineIds()).toEqual(['base', 'rule-0', 'rule-1', 'adjusted', 'cleaning', 'pet', 'venue-price', 'gst', 'payout', 'fee', 'total', 'deposit']);
    expect(line('base')).toEqual({ label: '20 guests × ₹300', amount: '₹6,000' });
    expect(line('rule-0')).toEqual({ label: 'Weekend +20%', amount: '+₹1,200' });
    expect(line('rule-1')).toEqual({ label: 'Off season -₹500', amount: '-₹500' });
    expect(line('adjusted')).toEqual({ label: 'After price rules', amount: '₹6,700' });
    expect(line('cleaning')).toEqual({ label: 'Cleaning fee', amount: '+₹500' });
    expect(line('pet')).toEqual({ label: 'Pet fee', amount: '+₹250' });
    expect(line('venue-price')).toEqual({ label: 'Venue price', amount: '₹7,450' });
    expect(line('gst')).toEqual({ label: 'GST 18%', amount: '+₹1,341' });
    expect(line('payout')).toEqual({ label: 'You receive', amount: '₹8,791' });
    expect(line('fee')).toEqual({ label: "Duncit fee 10% (added on top, paid from the host's share)", amount: '₹745' });
    expect(line('total')).toEqual({ label: 'Total', amount: '₹9,536' });
    expect(line('deposit')).toEqual({ label: 'Refundable deposit, paid at the venue', amount: '₹2,000' });
  });

  it('leaves out the lines a plain quote does not have', () => {
    render(<PriceBreakdownView breakdown={makeBreakdown()} />);
    expect(lineIds()).toEqual(['base', 'venue-price', 'payout', 'fee', 'total']);
    expect(line('total').amount).toBe('₹6,600');
  });

  it('floors the subtotal at zero when discounts outweigh the base', () => {
    const breakdown = makeBreakdown({
      base: 100,
      rules: [{ type: 'DATE_OVERRIDE', label: 'Free day', mode: 'FLAT', value: -200, amount: -200 }],
      rules_total: -200,
    });
    render(<PriceBreakdownView breakdown={breakdown} />);
    expect(line('adjusted').amount).toBe('₹0');
  });

  describe('a price that already includes the venue’s GST or Duncit’s fee', () => {
    /** A host offers a flat ₹1,000 at a venue charging 18% GST, Duncit at 10% — priced under each pair of switches. */
    const offered = (over: Partial<PriceBreakdown>) =>
      makeBreakdown({ model: 'FLAT', rate: 1000, base: 1000, quoted_price: 1000, gst_pct: 18, platform_fee_pct: 10, ...over });
    const includedTitle = () => screen.queryByTestId('price-included-title');

    it('both inside: the pod pays exactly the offer, and the GST and fee are listed as already in it', () => {
      render(
        <PriceBreakdownView
          breakdown={offered({
            gst_inclusive: true,
            commission_inclusive: true,
            venue_price: 762.71,
            taxes: 137.29,
            venue_payout: 900,
            platform_fee: 100,
            total: 1000,
          })}
        />,
      );
      expect(lineIds()).toEqual(['base', 'quoted', 'total', 'gst-included', 'fee-included', 'payout']);
      expect(line('quoted')).toEqual({ label: 'Quoted price', amount: '₹1,000' });
      expect(line('total')).toEqual({ label: 'Total', amount: '₹1,000' });
      expect(includedTitle()).toHaveTextContent('Already in the total');
      expect(line('gst-included')).toEqual({ label: 'GST 18%, included in the price', amount: '₹137.29' });
      expect(line('fee-included')).toEqual({ label: 'Duncit fee 10%, included in the price', amount: '₹100' });
      expect(line('payout')).toEqual({ label: 'You receive', amount: '₹900' });
      // Nothing says the fee is added on top.
      expect(screen.getByTestId('price-breakdown')).not.toHaveTextContent('added on top');
    });

    it('GST on top, fee inside: the GST is added to the offer, the fee comes out of it', () => {
      render(
        <PriceBreakdownView
          breakdown={offered({
            gst_inclusive: false,
            commission_inclusive: true,
            venue_price: 900,
            taxes: 162,
            venue_payout: 1062,
            platform_fee: 100,
            total: 1162,
          })}
        />,
      );
      expect(lineIds()).toEqual(['base', 'quoted', 'gst', 'total', 'fee-included', 'payout']);
      expect(line('gst')).toEqual({ label: 'GST 18%', amount: '+₹162' });
      expect(line('total').amount).toBe('₹1,162');
      expect(line('fee-included').amount).toBe('₹100');
      expect(line('payout').amount).toBe('₹1,062');
    });

    it('GST inside, fee on top: a host reads what the venue receives and Duncit’s fee added to the offer', () => {
      render(
        <PriceBreakdownView
          hostReads
          breakdown={offered({
            gst_inclusive: true,
            commission_inclusive: false,
            venue_price: 847.46,
            taxes: 152.54,
            venue_payout: 1000,
            platform_fee: 100,
            total: 1100,
            deposit: 500,
          })}
        />,
      );
      expect(lineIds()).toEqual(['base', 'quoted', 'fee', 'total', 'gst-included', 'payout', 'deposit']);
      expect(line('fee')).toEqual({ label: "Duncit fee 10% (added on top, paid from the host's share)", amount: '+₹100' });
      expect(line('gst-included')).toEqual({ label: 'GST 18%, included in the price', amount: '₹152.54' });
      expect(line('payout')).toEqual({ label: 'Venue receives', amount: '₹1,000' });
      // The refundable deposit stays last, outside the total.
      expect(line('deposit').amount).toBe('₹500');
    });

    it('reads as today’s quote when a switch is on but nothing sits inside the price (a venue that charges no GST)', () => {
      render(<PriceBreakdownView breakdown={offered({ gst_inclusive: true, gst_pct: 0, taxes: 0, venue_price: 1000, venue_payout: 1000, platform_fee: 100, total: 1100 })} />);
      expect(lineIds()).toEqual(['base', 'venue-price', 'payout', 'fee', 'total']);
      expect(includedTitle()).toBeNull();
    });

    it('keeps every quote frozen before the switches — both off — in today’s wording', () => {
      render(<PriceBreakdownView breakdown={offered({ venue_price: 1000, taxes: 180, venue_payout: 1180, platform_fee: 100, total: 1280 })} />);
      expect(lineIds()).toEqual(['base', 'venue-price', 'gst', 'payout', 'fee', 'total']);
      expect(line('fee').label).toBe("Duncit fee 10% (added on top, paid from the host's share)");
      expect(line('total').amount).toBe('₹1,280');
      expect(includedTitle()).toBeNull();
    });
  });

  it.each<[PriceBreakdown['model'], Partial<PriceBreakdown>, string]>([
    ['PER_HOUR', { rate: 1000, hours: 3, base: 3000 }, '3 h × ₹1,000'],
    ['PER_SLOT', { rate: 800, base: 800 }, 'Slot price'],
    ['FLAT', { rate: 5000, base: 5000 }, 'Flat price'],
  ])('explains a %s base', (model, over, label) => {
    render(<PriceBreakdownView breakdown={makeBreakdown({ model, ...over })} />);
    expect(line('base').label).toBe(label);
  });
});
