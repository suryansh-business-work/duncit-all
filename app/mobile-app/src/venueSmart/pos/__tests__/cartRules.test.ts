import { act, renderHook } from '@testing-library/react-native';

import { FoodTaxMode, VenueFoodModifierChoice } from '@/generated/graphql/graphql';

import {
  cartCount,
  cartFromBill,
  cartPreview,
  sameItem,
  toLineInputs,
  unitPaise,
  type CartLine,
} from '../cart';
import { dishDefaults, dishSchema, hasChoices, picksAt, toCartLine, togglePick } from '../dishForm';
import { useCart } from '../useCart';
import { useOpIds } from '../useOpIds';
import { BILL, CHAI, EXTRAS, LATTE, LATTE_LINE, MILK } from '../__fixtures__/pos';

let mockUuid = 0;
jest.mock('expo-crypto', () => ({ randomUUID: () => `op-${++mockUuid}` }));

const t = (key: string, options?: { vars: Record<string, string | number> }) =>
  options ? `${key} ${JSON.stringify(options.vars)}` : key;

const OAT = { group: 'Milk', option: 'Oat', price_paise: 4_000 };
const SHOT = { group: 'Extras', option: 'Extra shot', price_paise: 3_000 };
const latte = (over: Partial<CartLine> = {}): CartLine => ({
  key: 'k1',
  dish_id: 'd2',
  name: 'Latte',
  size: 'Large',
  modifiers: [OAT, SHOT],
  note: '',
  qty: 2,
  unit_paise: 18_000,
  ...over,
});

describe('the cart lines', () => {
  it('treats the same dish picked the same way (in any order) as one item', () => {
    expect(sameItem(latte(), latte({ modifiers: [SHOT, OAT] }))).toBe(true);
    expect(sameItem(latte(), latte({ size: 'Regular' }))).toBe(false);
    expect(sameItem(latte(), latte({ note: 'Hot' }))).toBe(false);
    expect(sameItem(latte(), latte({ modifiers: [OAT] }))).toBe(false);
    expect(sameItem(latte(), latte({ line_id: 'l2' }))).toBe(false);
  });

  it('prices a unit with its modifiers and counts every item', () => {
    expect(unitPaise(latte())).toBe(25_000);
    expect(cartCount([latte(), latte({ key: 'k2', qty: 3 })])).toBe(5);
  });

  it('previews the bill with tax added on top or inside', () => {
    const lines = [latte()];
    expect(cartPreview(lines, { tax_mode: FoodTaxMode.Exclusive, gst_pct: 5 }).total_paise).toBe(
      52_500,
    );
    expect(cartPreview(lines, { tax_mode: FoodTaxMode.Inclusive, gst_pct: 5 }).total_paise).toBe(
      50_000,
    );
  });

  it('sends what was picked and never a price; an empty note goes as none', () => {
    expect(
      toLineInputs([latte(), latte({ key: 'k2', line_id: 'l2', note: 'Hot', modifiers: [] })]),
    ).toEqual([
      {
        dish_id: 'd2',
        size: 'Large',
        modifiers: [
          { group: 'Milk', option: 'Oat' },
          { group: 'Extras', option: 'Extra shot' },
        ],
        note: null,
        qty: 2,
      },
      { line_id: 'l2', dish_id: 'd2', size: 'Large', modifiers: [], note: 'Hot', qty: 2 },
    ]);
  });

  it('starts from the bill lines not yet sent or cancelled, at the price the server set', () => {
    const lines = [
      ...BILL.lines,
      { ...LATTE_LINE, id: 'l3', voided: true },
      { ...LATTE_LINE, id: 'l4', note: null, qty: 2, line_paise: 30_000 },
    ];
    expect(cartFromBill({ lines })).toEqual([
      {
        key: 'l2',
        line_id: 'l2',
        dish_id: 'd2',
        name: 'Latte',
        size: 'Large',
        modifiers: [{ group: 'Milk', option: 'Oat', price_paise: 0 }],
        note: 'No sugar',
        qty: 1,
        unit_paise: 22_000,
      },
      expect.objectContaining({ key: 'l4', note: '', qty: 2, unit_paise: 15_000 }),
    ]);
  });
});

describe('customising a dish', () => {
  it('knows which dishes need choices and how a sheet starts', () => {
    expect(hasChoices(CHAI)).toBe(false);
    expect(hasChoices(LATTE)).toBe(true);
    expect(hasChoices({ ...CHAI, modifier_groups: LATTE.modifier_groups })).toBe(true);
    expect(dishDefaults(LATTE)).toEqual({ size: 'Regular', picks: [[], []], note: '', qty: 1 });
    expect(dishDefaults(CHAI)).toEqual({ size: '', picks: [], note: '', qty: 1 });
    expect(picksAt([['Oat']], 0)).toEqual(['Oat']);
    expect(picksAt([], 3)).toEqual([]);
  });

  it('needs a size and every required group, and a short note', () => {
    const result = dishSchema(t, LATTE).safeParse({
      size: '',
      picks: [[], []],
      note: 'x'.repeat(121),
      qty: 1,
    });
    expect(
      result.error?.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`),
    ).toEqual([
      'size: venueSmartPos.dish.pickSize',
      'picks.0: venueSmartPos.dish.pickOne {"group":"Milk"}',
      'note: venueSmartPos.common.tooLong {"max":120}',
    ]);
    expect(
      dishSchema(t, LATTE).safeParse({ size: 'Large', picks: [['Oat'], []], note: '', qty: 1 })
        .success,
    ).toBe(true);
    expect(dishSchema(t, CHAI).safeParse({ size: '', picks: [], note: '', qty: 1 }).success).toBe(
      true,
    );
    expect(dishSchema(t, CHAI).safeParse({ size: '', picks: [], note: '', qty: 0 }).success).toBe(
      false,
    );
  });

  it('swaps a one-choice pick, keeps a required one, and toggles a many-choice pick', () => {
    const [milk, extras] = [MILK, EXTRAS];
    expect(togglePick(milk, ['Dairy'], 'Oat')).toEqual(['Oat']);
    expect(togglePick(milk, ['Oat'], 'Oat')).toEqual(['Oat']);
    const optional = { ...milk, required: false };
    expect(togglePick(optional, ['Oat'], 'Oat')).toEqual([]);
    expect(togglePick(extras, ['Vanilla'], 'Extra shot')).toEqual(['Vanilla', 'Extra shot']);
    expect(togglePick(extras, ['Vanilla', 'Extra shot'], 'Vanilla')).toEqual(['Extra shot']);
    expect(extras.choose).toBe(VenueFoodModifierChoice.Many);
  });

  it('turns the sheet into a cart line priced from the menu', () => {
    expect(
      toCartLine(LATTE, {
        size: 'Large',
        picks: [['Oat'], ['Extra shot', 'Gone']],
        note: ' hot ',
        qty: 2,
      }),
    ).toEqual({
      dish_id: 'd2',
      name: 'Latte',
      size: 'Large',
      modifiers: [OAT, SHOT, { group: 'Extras', option: 'Gone', price_paise: 0 }],
      note: 'hot',
      qty: 2,
      unit_paise: 18_000,
    });
    expect(toCartLine(CHAI, { size: '', picks: [], note: '', qty: 1 })).toMatchObject({
      size: null,
      unit_paise: 6_000,
    });
  });
});

describe('useCart', () => {
  const chai = {
    dish_id: 'd1',
    name: 'Masala chai',
    size: null,
    modifiers: [],
    note: '',
    qty: 1,
    unit_paise: 6_000,
  };

  it('adds a new pick as a line and the same pick onto its line, up to 999', () => {
    const { result } = renderHook(() => useCart());
    act(() => result.current.add(chai));
    act(() => result.current.add({ ...chai, qty: 2 }));
    expect(result.current.lines).toEqual([{ ...chai, key: 'new-1', qty: 3 }]);
    act(() => result.current.add({ ...chai, qty: 999 }));
    expect(result.current.lines.map((line) => line.qty)).toEqual([999]);
    act(() => result.current.add({ ...chai, note: 'Strong' }));
    expect(result.current.lines.map((line) => line.key)).toEqual(['new-1', 'new-2']);
    act(() => result.current.add({ ...chai, note: 'Strong' }));
    expect(result.current.lines.map((line) => line.qty)).toEqual([999, 2]);
  });

  it('changes a quantity, caps it, and takes a line off at zero', () => {
    const { result } = renderHook(() => useCart([latte()]));
    act(() => result.current.setQty('k1', 5));
    expect(result.current.lines.map((line) => line.qty)).toEqual([5]);
    act(() => result.current.setQty('k1', 2_000));
    expect(result.current.lines.map((line) => line.qty)).toEqual([999]);
    act(() => result.current.setQty('other', 3));
    expect(result.current.lines).toHaveLength(1);
    act(() => result.current.setQty('k1', 0));
    expect(result.current.lines).toEqual([]);
  });
});

describe('useOpIds', () => {
  it('answers the same id for a retried action until it is done, then a new one', () => {
    const { result } = renderHook(() => useOpIds());
    const first = result.current.take('cash:o1:100');
    expect(result.current.take('cash:o1:100')).toBe(first);
    expect(result.current.take('cash:o1:200')).not.toBe(first);
    result.current.done('cash:o1:100');
    expect(result.current.take('cash:o1:100')).not.toBe(first);
  });
});
