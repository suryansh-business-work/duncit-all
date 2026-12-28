import { mandatoryChargesTotal, placeChargeRows } from '../../pod.placeCharges';

describe('placeChargeRows', () => {
  it('serves every stored field, and fills what an old row never had', () => {
    expect(
      placeChargeRows([
        { label: 'Entry', amount: 200, note: 'At the gate', is_mandatory: true },
        { label: 'Locker', amount: 50, note: '', is_mandatory: false },
        { label: 'Court' },
      ])
    ).toEqual([
      { label: 'Entry', amount: 200, note: 'At the gate', is_mandatory: true },
      { label: 'Locker', amount: 50, note: '', is_mandatory: false },
      // Saved before the question existed: nothing is claimed for the host.
      { label: 'Court', amount: 0, note: null, is_mandatory: null },
    ]);
  });

  it('is an empty list for a pod with no charges', () => {
    expect(placeChargeRows(null)).toEqual([]);
    expect(placeChargeRows(undefined)).toEqual([]);
  });
});

describe('mandatoryChargesTotal', () => {
  it('adds only what every guest must pay', () => {
    expect(
      mandatoryChargesTotal([
        { label: 'Entry', amount: 200, is_mandatory: true },
        { label: 'Cover', amount: 100, is_mandatory: true },
        { label: 'Locker', amount: 50, is_mandatory: false },
        { label: 'Court', amount: 75 },
        { label: 'Blank', amount: null, is_mandatory: true },
      ])
    ).toBe(300);
  });

  it('is 0 when there is nothing to add', () => {
    expect(mandatoryChargesTotal(undefined)).toBe(0);
    expect(mandatoryChargesTotal([])).toBe(0);
  });
});
