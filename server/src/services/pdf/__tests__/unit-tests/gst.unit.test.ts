import {
  gstState,
  gstinState,
  hasGstin,
  intraStateLines,
  isTaxInvoice,
  pctLabel,
  plainTitle,
  stateLabel,
  taxSplit,
} from '../../gst';

const UP = '09ABCDE1234F1Z5';

describe('gstState', () => {
  it('reads a state by name, ISO code, GST code or an older spelling', () => {
    const delhi = { code: '07', name: 'Delhi' };
    for (const spelling of ['Delhi', 'delhi', ' New  Delhi ', 'DL', '07']) expect(gstState(spelling)).toEqual(delhi);
    expect(gstState('Jammu & Kashmir')?.code).toBe('01');
    expect(gstState('UT')?.name).toBe('Uttarakhand');
    expect(gstState('Orissa')?.code).toBe('21');
  });

  it('answers null for anything it does not know, rather than guessing', () => {
    for (const value of [undefined, null, '', 'Bavaria', '99']) expect(gstState(value)).toBeNull();
  });
});

describe('a GSTIN', () => {
  it('is accepted only in its 15-character form, whatever the case', () => {
    expect(hasGstin(UP)).toBe(true);
    expect(hasGstin(` ${UP.toLowerCase()} `)).toBe(true);
    for (const value of [undefined, null, '', 'NA', '09ABCDE1234F1Z']) expect(hasGstin(value)).toBe(false);
  });

  it('names the state it is registered in', () => {
    expect(gstinState(UP)).toEqual({ code: '09', name: 'Uttar Pradesh' });
    expect(gstinState('99ABCDE1234F1Z5')).toBeNull();
    expect(gstinState('')).toBeNull();
    expect(stateLabel({ code: '09', name: 'Uttar Pradesh' })).toBe('Uttar Pradesh (09)');
  });

  it('makes a tax invoice only together with tax charged', () => {
    expect(isTaxInvoice(18, UP)).toBe(true);
    expect(isTaxInvoice(0, UP)).toBe(false);
    expect(isTaxInvoice(18, '')).toBe(false);
  });
});

describe('plainTitle', () => {
  it('drops a claim to be a tax invoice and keeps every other title', () => {
    expect(plainTitle('TAX INVOICE')).toBe('INVOICE');
    expect(plainTitle('Host taxinvoice')).toBe('INVOICE');
    expect(plainTitle('PRODUCT INVOICE')).toBe('PRODUCT INVOICE');
  });
});

describe('taxSplit', () => {
  const split = (placeOfSupply?: string, amount = 152.55, supplierGstin = UP) =>
    taxSplit({ amount, pct: 18, supplierGstin, placeOfSupply });

  it('halves the tax within the supplier state, and the halves add up to it exactly', () => {
    const { place, lines } = split('Uttar Pradesh');
    expect(place?.code).toBe('09');
    expect(lines).toEqual([
      { label: 'CGST (9%)', amount: 76.28 },
      { label: 'SGST (9%)', amount: 76.27 },
    ]);
  });

  it('charges it whole as IGST when the supply is made in another state', () => {
    expect(split('MH').lines).toEqual([{ label: 'IGST (18%)', amount: 152.55 }]);
  });

  it("reads an unknown place of supply as the supplier's own state", () => {
    expect(split(undefined).place?.code).toBe('09');
    expect(split('Somewhere').lines[0].label).toBe('CGST (9%)');
  });

  it('says UTGST in a union territory without a legislature, and SGST in one with', () => {
    expect(split('Chandigarh', 10, '04ABCDE1234F1Z5').lines[1].label).toBe('UTGST (9%)');
    expect(split('Delhi', 10, '07ABCDE1234F1Z5').lines[1].label).toBe('SGST (9%)');
  });

  it('still halves when the supplier state cannot be read from the GSTIN', () => {
    expect(split(undefined, 10, '99ABCDE1234F1Z5').place).toBeNull();
    expect(split('MH', 10, '99ABCDE1234F1Z5').lines[0].label).toBe('CGST (9%)');
    expect(intraStateLines(5, 9, 9, null).map((line) => line.label)).toEqual(['CGST (2.5%)', 'SGST (2.5%)']);
  });
});

describe('pctLabel', () => {
  it('prints a blended rate to two decimals and a slab rate as it is', () => {
    expect(pctLabel(13.4627)).toBe('13.46%');
    expect(pctLabel(2.5)).toBe('2.5%');
    expect(pctLabel(18)).toBe('18%');
  });
});
