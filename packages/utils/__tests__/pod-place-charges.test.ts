import { describe, expect, it } from 'vitest';
import {
  newPlaceCharge,
  placeChargePayer,
  placeChargeTagKey,
  placeChargesTicketDraft,
  placeChargesTotal,
  podPriceText,
} from '../src/pod-place-charges';

describe('placeChargeTagKey', () => {
  it('names who pays only when the host has said', () => {
    expect(placeChargeTagKey({ is_mandatory: true })).toBe('mweb.podDetails.chargeMandatory');
    expect(placeChargeTagKey({ is_mandatory: false })).toBe('mweb.podDetails.chargeOptional');
    expect(placeChargeTagKey({ is_mandatory: null })).toBeNull();
    expect(placeChargeTagKey({})).toBeNull();
  });
});

describe('a charge in the host form', () => {
  it('starts blank, as one every guest pays', () => {
    expect(newPlaceCharge()).toEqual({ label: '', amount: 0, note: '', is_mandatory: true });
    expect(placeChargePayer(newPlaceCharge())).toBe('everyone');
  });

  it('picks "only if used", or nothing until the host is asked', () => {
    expect(placeChargePayer({ is_mandatory: false })).toBe('ifUsed');
    expect(placeChargePayer({ is_mandatory: null })).toBe('');
    expect(placeChargePayer({})).toBe('');
  });
});

describe('podPriceText', () => {
  const base = {
    money: (amount: number) => `₹${amount}`,
    t: (key: string, { vars }: { vars: Record<string, string> }) => `${key}:${Object.values(vars).join('+')}`,
  };

  it('leaves the ticket price alone when nobody has to pay at the venue', () => {
    expect(podPriceText({ ...base, price: 'Free', isFree: true, mandatoryCharges: null })).toBe('Free');
    expect(podPriceText({ ...base, price: '₹299', isFree: false, mandatoryCharges: 0 })).toBe('₹299');
  });

  it('never reads plain Free when every guest pays at the venue', () => {
    expect(podPriceText({ ...base, price: 'Free', isFree: true, mandatoryCharges: 200 })).toBe('mweb.podDetails.payAtVenue:₹200');
  });

  it('says the venue charge beside a paid ticket', () => {
    expect(podPriceText({ ...base, price: '₹299', isFree: false, mandatoryCharges: 200 })).toBe(
      'mweb.podDetails.pricePlusAtVenue:₹299+₹200',
    );
  });
});

describe('placeChargesTotal', () => {
  it('adds every listed amount', () => {
    expect(
      placeChargesTotal([
        { label: 'Entry', amount: 200 },
        { label: 'Table', amount: 350, note: 'Per table of 4' },
      ]),
    ).toBe(550);
  });

  it('is 0 for no charges at all', () => {
    expect(placeChargesTotal([])).toBe(0);
    expect(placeChargesTotal(null)).toBe(0);
    expect(placeChargesTotal(undefined)).toBe(0);
  });

  it('counts a non-numeric amount as 0 instead of turning the total into NaN', () => {
    expect(
      placeChargesTotal([
        { label: 'Entry', amount: Number.NaN },
        { label: 'Cover', amount: 100 },
      ]),
    ).toBe(100);
  });
});

describe('placeChargesTicketDraft', () => {
  const draft = placeChargesTicketDraft({
    podId: 'pod-1',
    podTitle: 'Sunday Board Games',
    currencySymbol: '₹',
    charges: [
      { label: 'Entry', amount: 200, note: '  Includes one drink ' },
      { label: 'Table', amount: 300, note: '   ' },
    ],
  });

  it('files a BOOKING ticket linked to the pod', () => {
    expect(draft.category).toBe('BOOKING');
    expect(draft.pod_id).toBe('pod-1');
    expect(draft.pod_title).toBe('Sunday Board Games');
    expect(draft.subject).toBe('Place charges look wrong — Sunday Board Games');
  });

  it('lists every charge as the member saw it, with the total', () => {
    const lines = draft.body_text.split('\n');
    expect(lines).toContain('Pod id: pod-1');
    expect(lines).toContain('- Entry: ₹200 (Includes one drink)');
    // A blank note adds nothing rather than an empty "()".
    expect(lines).toContain('- Table: ₹300');
    expect(lines).toContain('Total: ₹500');
  });

  it('writes a charge with no note and an unreadable amount as ₹0, without parentheses', () => {
    const lines = placeChargesTicketDraft({
      podId: 'pod-2',
      podTitle: 'Open Mic',
      currencySymbol: '₹',
      charges: [
        { label: 'Cover', amount: Number.NaN },
        { label: 'Entry', amount: 150, note: null },
      ],
    }).body_text.split('\n');
    expect(lines).toContain('- Cover: ₹0');
    expect(lines).toContain('- Entry: ₹150');
    expect(lines).toContain('Total: ₹150');
  });
});
