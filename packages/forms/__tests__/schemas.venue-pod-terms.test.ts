/**
 * The pod's own terms a host names beside a venue booking (ticket price and
 * minimum paid guests) — one rule for Create Pod and the host's accept /
 * counter on mWeb, Partners and the native app. Every message assertion is on a KEY.
 */
import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import {
  POD_TICKET_PRICE_MAX,
  makePodTermsShape,
  minPaidGuestsOk,
  podTermsDefaults,
  podTermsInputOf,
  podTermsValid,
  ticketPriceOk,
} from '../src/schemas';

const t = (key: string, options?: { vars?: Record<string, string | number> }) =>
  options?.vars ? `${key}:${JSON.stringify(options.vars)}` : key;

describe('ticketPriceOk', () => {
  it('takes a whole amount from 1 to the server bound', () => {
    expect(ticketPriceOk('1')).toBe(true);
    expect(ticketPriceOk(` ${POD_TICKET_PRICE_MAX} `)).toBe(true);
    expect(POD_TICKET_PRICE_MAX).toBe(1999);
  });

  it('refuses empty, zero, fractions and anything past the bound', () => {
    for (const text of ['', '  ', '0', '12.5', 'abc', String(POD_TICKET_PRICE_MAX + 1)]) {
      expect(ticketPriceOk(text)).toBe(false);
    }
  });
});

describe('minPaidGuestsOk', () => {
  it("is optional, and otherwise from 1 to the spots less the host's own seat", () => {
    expect(minPaidGuestsOk('', 20)).toBe(true);
    expect(minPaidGuestsOk('  ', 20)).toBe(true);
    expect(minPaidGuestsOk('1', 20)).toBe(true);
    expect(minPaidGuestsOk('19', 20)).toBe(true);
  });

  it('refuses zero, the host seat counted, and fractions', () => {
    expect(minPaidGuestsOk('0', 20)).toBe(false);
    expect(minPaidGuestsOk('20', 20)).toBe(false);
    expect(minPaidGuestsOk('2.5', 20)).toBe(false);
  });
});

describe('makePodTermsShape', () => {
  const schema = z.object(makePodTermsShape(t, 20));

  it('passes usable terms, the minimum left empty', () => {
    expect(schema.safeParse({ ticket_price: '500', min_paid_guests: '' }).success).toBe(true);
    expect(schema.safeParse({ ticket_price: '500', min_paid_guests: '8' }).success).toBe(true);
  });

  it('names the bound in each message', () => {
    const parsed = schema.safeParse({ ticket_price: '0', min_paid_guests: '20' });
    expect(parsed.success).toBe(false);
    const messages = parsed.success ? [] : parsed.error.issues.map((issue) => `${issue.path.join('.')}=${issue.message}`);
    expect(messages).toEqual([
      'ticket_price=availability.agreement.ticketPriceInvalid:{"max":1999}',
      'min_paid_guests=availability.agreement.minPaidGuestsInvalid:{"max":19}',
    ]);
  });
});

describe('podTermsDefaults', () => {
  it("starts from the pod's own terms, blank where it has none", () => {
    expect(podTermsDefaults({ ticket_price: 500, min_paid_guests: 8 })).toEqual({ ticket_price: '500', min_paid_guests: '8' });
    expect(podTermsDefaults({ ticket_price: null, min_paid_guests: null })).toEqual({ ticket_price: '', min_paid_guests: '' });
    expect(podTermsDefaults(null)).toEqual({ ticket_price: '', min_paid_guests: '' });
  });
});

describe('podTermsValid', () => {
  it('needs both fields usable', () => {
    expect(podTermsValid({ ticket_price: '500', min_paid_guests: '8' }, 20)).toBe(true);
    expect(podTermsValid({ ticket_price: '', min_paid_guests: '8' }, 20)).toBe(false);
    expect(podTermsValid({ ticket_price: '500', min_paid_guests: '25' }, 20)).toBe(false);
  });
});

describe('podTermsInputOf', () => {
  const pod = { ticket_price: 500, min_paid_guests: 8 };

  it('sends nothing when the host changed nothing', () => {
    expect(podTermsInputOf(pod, { ticket_price: '500', min_paid_guests: '8' })).toBeNull();
  });

  it('sends only what changed', () => {
    expect(podTermsInputOf(pod, { ticket_price: ' 600 ', min_paid_guests: '8' })).toEqual({ ticket_price: 600 });
    expect(podTermsInputOf(pod, { ticket_price: '500', min_paid_guests: ' 10 ' })).toEqual({ min_paid_guests: 10 });
  });

  it('never clears a minimum already set when the field is emptied', () => {
    expect(podTermsInputOf(pod, { ticket_price: '500', min_paid_guests: '' })).toBeNull();
  });
});
