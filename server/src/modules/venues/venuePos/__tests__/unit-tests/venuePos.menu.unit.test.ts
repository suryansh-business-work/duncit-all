/**
 * What the POS adds to a dish on the food menu: a save that leaves a field out
 * keeps what the dish has, a sent field is checked and replaces it, and a dish
 * saved before the POS reads as kitchen, one price, no modifiers, in stock.
 */
import { GraphQLError } from 'graphql';
import { assertUniqueBarcodes, normalizePosMenuFields, toPosMenuFieldsPub, type VenueFoodPosFields } from '../../venuePos.menu';

const DISH = 'Cappuccino';

const stored: VenueFoodPosFields = {
  station: 'BAR',
  sizes: [{ name: 'Regular', ml: 250, price: 160 }],
  modifier_groups: [{ name: 'Milk', required: true, choose: 'ONE', options: [{ name: 'Oat', price: 30 }] }],
  sold_out: true,
  barcode: '8901234567890',
};

const milk = (extra: Record<string, unknown> = {}) => ({ name: 'Milk', options: [{ name: 'Oat', price: 30 }], ...extra });

/** The message a save is refused with; fails the test when it is not refused as BAD_USER_INPUT. */
function refused(raw: Record<string, unknown>, current?: VenueFoodPosFields): string {
  try {
    normalizePosMenuFields(raw, current, DISH);
  } catch (error) {
    expect(error).toBeInstanceOf(GraphQLError);
    expect((error as GraphQLError).extensions.code).toBe('BAD_USER_INPUT');
    return (error as GraphQLError).message;
  }
  throw new Error('Expected the save to be refused');
}

describe('normalizePosMenuFields: what a save leaves out', () => {
  it('keeps every stored POS field when an older client sends none of them', () => {
    expect(normalizePosMenuFields({ name: DISH, price: 180 }, stored, DISH)).toEqual(stored);
  });

  it('treats null and an empty station as left out', () => {
    expect(normalizePosMenuFields({ station: null, sizes: null, modifier_groups: null, sold_out: null, barcode: null }, stored, DISH)).toEqual(stored);
    expect(normalizePosMenuFields({ station: '' }, stored, DISH).station).toBe('BAR');
  });

  it('gives a new dish the kitchen, one price, no modifiers and in stock', () => {
    expect(normalizePosMenuFields({}, undefined, DISH)).toEqual({ station: 'KITCHEN', sizes: [], modifier_groups: [], sold_out: false, barcode: '' });
    expect(normalizePosMenuFields({}, {}, DISH)).toEqual({ station: 'KITCHEN', sizes: [], modifier_groups: [], sold_out: false, barcode: '' });
  });
});

describe('normalizePosMenuFields: what a save sends', () => {
  it('replaces each field it names, and empties a list sent empty', () => {
    const saved = normalizePosMenuFields({ station: 'KITCHEN', sizes: [], modifier_groups: [], sold_out: false, barcode: '' }, stored, DISH);
    expect(saved).toEqual({ station: 'KITCHEN', sizes: [], modifier_groups: [], sold_out: false, barcode: '' });
  });

  it('trims a barcode and refuses one with spaces inside or over 64 characters', () => {
    expect(normalizePosMenuFields({ barcode: ' 8909999999999 ' }, stored, DISH).barcode).toBe('8909999999999');
    const message = `Enter the barcode of "${DISH}" as up to 64 letters, digits or symbols, with no spaces`;
    expect(refused({ barcode: '890 123' })).toBe(message);
    expect(refused({ barcode: '9'.repeat(65) })).toBe(message);
  });

  it('marks a dish sold out only for a real true', () => {
    expect(normalizePosMenuFields({ sold_out: true }, undefined, DISH).sold_out).toBe(true);
    expect(normalizePosMenuFields({ sold_out: 'yes' }, stored, DISH).sold_out).toBe(false);
  });

  it('reads a list that is not a list as empty', () => {
    expect(normalizePosMenuFields({ sizes: 'Large', modifier_groups: 7 }, stored, DISH)).toMatchObject({ sizes: [], modifier_groups: [] });
  });

  it('trims sizes, rounds rupees to paise, and takes ml as a whole number or nothing', () => {
    const { sizes } = normalizePosMenuFields(
      {
        sizes: [
          { name: '  Small ', ml: '200', price: '99.999' },
          { name: 'Large', ml: 400, price: 1 },
          { name: 'Jug', ml: null, price: 500 },
          { name: 'Shot', ml: '', price: 60 },
          { name: 'Pint', price: 100_000 },
        ],
      },
      undefined,
      DISH
    );
    expect(sizes).toEqual([
      { name: 'Small', ml: 200, price: 100 },
      { name: 'Large', ml: 400, price: 1 },
      { name: 'Jug', ml: null, price: 500 },
      { name: 'Shot', ml: null, price: 60 },
      { name: 'Pint', ml: null, price: 100_000 },
    ]);
  });

  it('builds modifier groups: one option by default, many when asked, required only for true, free options allowed', () => {
    const { modifier_groups: groups } = normalizePosMenuFields(
      {
        modifier_groups: [
          milk({ required: 'yes', choose: null }),
          { name: 'Extras', required: true, choose: 'MANY', options: [{ name: 'Shot', price: 40 }, { name: 'Cinnamon', price: 0 }] },
          { name: 'Sugar', choose: 'ONE', options: [{ name: 'None', price: 0 }] },
        ],
      },
      undefined,
      DISH
    );
    expect(groups).toEqual([
      { name: 'Milk', required: false, choose: 'ONE', options: [{ name: 'Oat', price: 30 }] },
      { name: 'Extras', required: true, choose: 'MANY', options: [{ name: 'Shot', price: 40 }, { name: 'Cinnamon', price: 0 }] },
      { name: 'Sugar', required: false, choose: 'ONE', options: [{ name: 'None', price: 0 }] },
    ]);
  });

  it('takes up to six sizes, six groups and twelve options', () => {
    const sizes = Array.from({ length: 6 }, (_unused, index) => ({ name: `S${index}`, price: 10 }));
    const options = Array.from({ length: 12 }, (_unused, index) => ({ name: `O${index}`, price: 0 }));
    const groups = Array.from({ length: 6 }, (_unused, index) => ({ name: `G${index}`, options }));
    const saved = normalizePosMenuFields({ sizes, modifier_groups: groups }, undefined, DISH);
    expect(saved.sizes).toHaveLength(6);
    expect(saved.modifier_groups).toHaveLength(6);
    expect(saved.modifier_groups[0].options).toHaveLength(12);
  });
});

describe('normalizePosMenuFields: refusals', () => {
  it('refuses a station other than BAR or KITCHEN', () => {
    expect(refused({ station: 'GRILL' })).toBe('Choose where the dish is made: BAR or KITCHEN');
  });

  it('refuses more than six sizes, six groups or twelve options', () => {
    const seven = Array.from({ length: 7 }, (_unused, index) => ({ name: `S${index}`, price: 10 }));
    expect(refused({ sizes: seven })).toBe(`"${DISH}" can have at most 6 sizes`);
    expect(refused({ modifier_groups: seven.map((each) => milk({ name: each.name })) })).toBe(`"${DISH}" can have at most 6 modifier groups`);
    const thirteen = Array.from({ length: 13 }, (_unused, index) => ({ name: `O${index}`, price: 0 }));
    expect(refused({ modifier_groups: [milk({ options: thirteen })] })).toBe(`A modifier group of "${DISH}" can have at most 12 options`);
  });

  it('refuses a size, group or option without a name of up to 40 characters', () => {
    expect(refused({ sizes: [{ name: '   ', price: 10 }] })).toBe(`Give every size of "${DISH}" a name of up to 40 characters`);
    expect(refused({ sizes: [{ name: 'x'.repeat(41), price: 10 }] })).toBe(`Give every size of "${DISH}" a name of up to 40 characters`);
    expect(refused({ sizes: ['Large'] })).toBe(`Give every size of "${DISH}" a name of up to 40 characters`);
    expect(refused({ modifier_groups: [{ name: 7, options: [{ name: 'Oat' }] }] })).toBe(`Give every modifier group of "${DISH}" a name of up to 40 characters`);
    expect(refused({ modifier_groups: [milk({ options: [null] })] })).toBe(`Give every option of "${DISH}" a name of up to 40 characters`);
  });

  it('refuses ml that is not a whole number from 1 to 5000', () => {
    const message = `Enter the ml of each size of "${DISH}" as a whole number`;
    for (const ml of [0, 5001, 250.5, 'lots']) {
      expect(refused({ sizes: [{ name: 'Large', ml, price: 10 }] })).toBe(message);
    }
    expect(normalizePosMenuFields({ sizes: [{ name: 'Tank', ml: 5000, price: 10 }] }, undefined, DISH).sizes[0].ml).toBe(5000);
  });

  it('refuses a size price below ₹1, an option price below ₹0, a price over the cap, or no price at all', () => {
    expect(refused({ sizes: [{ name: 'Large', price: 0.99 }] })).toBe(`Enter a price from 1 to 100000 for each size of "${DISH}"`);
    expect(refused({ sizes: [{ name: 'Large', price: 100_000.01 }] })).toBe(`Enter a price from 1 to 100000 for each size of "${DISH}"`);
    expect(refused({ sizes: [{ name: 'Large', price: 'free' }] })).toBe(`Enter a price from 1 to 100000 for each size of "${DISH}"`);
    expect(refused({ sizes: [{ name: 'Large' }] })).toBe(`Enter a price from 1 to 100000 for each size of "${DISH}"`);
    expect(refused({ modifier_groups: [milk({ options: [{ name: 'Oat', price: -1 }] })] })).toBe(`Enter a price from 0 to 100000 for each option of "${DISH}"`);
  });

  it('refuses a group with no options', () => {
    expect(refused({ modifier_groups: [milk({ options: [] })] })).toBe(`Add at least one option to "Milk" of "${DISH}"`);
    expect(refused({ modifier_groups: [milk({ options: undefined })] })).toBe(`Add at least one option to "Milk" of "${DISH}"`);
  });

  it('refuses a group that takes neither one option nor many', () => {
    expect(refused({ modifier_groups: [milk({ choose: 'SOME' })] })).toBe('Choose whether "Milk" takes one option or many');
  });

  it('refuses the same size, group or option twice, whatever the case', () => {
    expect(refused({ sizes: [{ name: 'Large', price: 10 }, { name: 'LARGE', price: 12 }] })).toBe(`"${DISH}" lists the same size twice`);
    expect(refused({ modifier_groups: [milk(), milk({ name: 'milk' })] })).toBe(`"${DISH}" lists the same modifier group twice`);
    expect(refused({ modifier_groups: [milk({ options: [{ name: 'Oat', price: 0 }, { name: 'oat ', price: 5 }] })] })).toBe(`"${DISH}" lists the same option twice`);
  });
});

describe('assertUniqueBarcodes', () => {
  it('lets any number of dishes have no barcode, and different dishes different ones', () => {
    expect(() => assertUniqueBarcodes([{ name: 'Chai', barcode: '' }, { name: 'Coffee' }, { name: 'Cola', barcode: 'A1' }, { name: 'Soda', barcode: 'A2' }])).not.toThrow();
  });

  it('refuses two dishes with one barcode, whatever its case, naming both', () => {
    expect(() => assertUniqueBarcodes([{ name: 'Cola', barcode: 'abc1' }, { name: 'Chai' }, { name: 'Soda', barcode: 'ABC1' }])).toThrow('"Cola" and "Soda" have the same barcode');
  });
});

describe('toPosMenuFieldsPub', () => {
  it('reads a dish saved before the POS as kitchen, one price, no modifiers, in stock, no barcode', () => {
    expect(toPosMenuFieldsPub({})).toEqual({ station: 'KITCHEN', sizes: [], modifier_groups: [], sold_out: false, barcode: null });
  });

  it('fills gaps inside stored sizes and groups', () => {
    const partial = {
      station: 'BAR',
      sizes: [{ name: 'Regular', price: 160 }],
      modifier_groups: [{ name: 'Milk' }],
      sold_out: true,
    } as unknown as VenueFoodPosFields;
    expect(toPosMenuFieldsPub(partial)).toEqual({
      station: 'BAR',
      sizes: [{ name: 'Regular', ml: null, price: 160 }],
      modifier_groups: [{ name: 'Milk', required: false, choose: 'ONE', options: [] }],
      sold_out: true,
      barcode: null,
    });
  });

  it('passes a full dish through as stored', () => {
    expect(toPosMenuFieldsPub(stored)).toEqual(stored);
  });
});
