import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import {
  blankVenueTaxValues,
  makeVenueTaxRefinement,
  toVenueTaxInput,
  toVenueTaxValues,
  venueTaxNotes,
  venueTaxShape,
  type VenueTaxValues,
} from '../src/schemas/venue-tax';

const t = (key: string) => key;
const schema = z.object(venueTaxShape).superRefine(makeVenueTaxRefinement(t));
const rates = { standard_food_gst_pct: 5, specified_premises_gst_pct: 18, tariff_threshold: 7500 };
const values = (over: Partial<VenueTaxValues> = {}): VenueTaxValues => ({ ...blankVenueTaxValues, ...over });
const hotel = (over: Partial<VenueTaxValues> = {}) => values({ tax_category: 'HOTEL', ...over });
const paths = (input: VenueTaxValues) => (schema.safeParse(input).error?.issues ?? []).map((i) => i.path.join('.'));

describe('venue tax refinement', () => {
  it('asks nothing of a venue that declares no business type or is not a hotel', () => {
    expect(paths(values())).toEqual([]);
    expect(paths(values({ tax_category: 'RESTAURANT' }))).toEqual([]);
  });

  it('asks a hotel for its room rate unless it opted in', () => {
    expect(paths(hotel())).toEqual(['room_tariff']);
    expect(paths(hotel({ specified_premises_opted_in: true }))).toEqual([]);
    expect(paths(hotel({ room_tariff: '0' }))).toEqual([]);
    expect(paths(hotel({ room_tariff: 10_000_000 }))).toEqual([]);
  });

  it.each(['-1', 'abc', 10_000_001, '   '])('refuses %s as a room rate', (room_tariff) => {
    expect(paths(hotel({ room_tariff }))).toEqual(['room_tariff']);
  });
});

describe('toVenueTaxValues', () => {
  it('is blank with nothing declared', () => {
    expect(toVenueTaxValues(null)).toEqual(blankVenueTaxValues);
    expect(toVenueTaxValues(undefined)).toEqual(blankVenueTaxValues);
  });

  it('reads a stored declaration back into the form', () => {
    const profile = { registration: 'COMPOSITION', category: 'HOTEL', room_tariff: 9000, specified_premises_opted_in: true };
    expect(toVenueTaxValues(profile)).toEqual(
      hotel({ tax_scheme: 'COMPOSITION', room_tariff: 9000, specified_premises_opted_in: true })
    );
  });

  it('shows an unregistered venue the regular scheme, and fills the gaps', () => {
    expect(toVenueTaxValues({ registration: 'UNREGISTERED' })).toEqual(blankVenueTaxValues);
  });
});

describe('toVenueTaxInput', () => {
  it('sends nothing until a business type is picked, so the server keeps what it has', () => {
    expect(toVenueTaxInput(values(), true)).toEqual({});
  });

  it('is unregistered without a GSTIN, whatever scheme the form still holds', () => {
    const input = toVenueTaxInput(values({ tax_scheme: 'COMPOSITION', tax_category: 'RESTAURANT' }), false);
    expect(input.tax_profile?.registration).toBe('UNREGISTERED');
  });

  it('drops the hotel answers of a venue that is not a hotel', () => {
    const input = values({ tax_category: 'OTHER', room_tariff: 9000, specified_premises_opted_in: true });
    expect(toVenueTaxInput(input, true)).toEqual({
      tax_profile: { registration: 'REGISTERED', category: 'OTHER', room_tariff: null, specified_premises_opted_in: false },
    });
  });

  it("sends a hotel's scheme and room rate as numbers", () => {
    const input = hotel({ tax_scheme: 'COMPOSITION', room_tariff: '8000' });
    expect(toVenueTaxInput(input, true)).toEqual({
      tax_profile: { registration: 'COMPOSITION', category: 'HOTEL', room_tariff: 8000, specified_premises_opted_in: false },
    });
  });
});

describe('venueTaxNotes', () => {
  it('says only that no GST is charged without a GSTIN or on composition', () => {
    expect(venueTaxNotes(hotel(), false, rates)).toEqual([{ key: 'shell.venueTax.unregisteredNote', severity: 'info' }]);
    expect(venueTaxNotes(hotel({ tax_scheme: 'COMPOSITION' }), true, rates)).toEqual([
      { key: 'shell.venueTax.compositionNote', severity: 'warning' },
    ]);
  });

  it('states no rate before the server names one', () => {
    expect(venueTaxNotes(values(), true)).toEqual([]);
    expect(venueTaxNotes(values(), true, null)).toEqual([]);
  });

  it('says billing is unchanged while nothing is declared', () => {
    expect(venueTaxNotes(values(), true, rates)).toEqual([{ key: 'shell.venueTax.notDeclaredNote', severity: 'info' }]);
  });

  it('is specified premises only above the threshold, not at it', () => {
    const standard = [{ key: 'shell.venueTax.standardRateNote', severity: 'info', vars: { pct: 5 } }];
    const specified = [{ key: 'shell.venueTax.specifiedPremisesNote', severity: 'warning', vars: { pct: 18 } }];
    expect(venueTaxNotes(hotel({ room_tariff: 7500 }), true, rates)).toEqual(standard);
    expect(venueTaxNotes(hotel({ room_tariff: 7501 }), true, rates)).toEqual(specified);
    expect(venueTaxNotes(hotel({ specified_premises_opted_in: true }), true, rates)).toEqual(specified);
    expect(venueTaxNotes(values({ tax_category: 'RESTAURANT', room_tariff: 9000 }), true, rates)).toEqual(standard);
  });
});
