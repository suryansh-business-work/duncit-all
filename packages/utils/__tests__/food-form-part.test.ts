import { describe, expect, it } from 'vitest';
import { hiddenFoodErrorKey, hiddenFoodErrorMessage } from '../src/food-form-part';

/** react-hook-form files each refusal as `{ type, message, ref }`, nested like the values. */
const refusal = (message: string) => ({ type: 'custom', message, ref: { name: 'field' } });

describe('hiddenFoodErrorMessage', () => {
  it('names nothing for the whole food block, which shows every field', () => {
    expect(hiddenFoodErrorMessage({ food_ordering: { enabled: refusal('No account') } }, 'all')).toBeNull();
  });

  it('names a settings refusal on the Food Menu, and ignores the dishes it shows itself', () => {
    const errors = {
      food_menu: [{ name: refusal('Give this menu item a name') }],
      food_ordering: { enabled: refusal('No Razorpay account is linked yet') },
    };
    expect(hiddenFoodErrorMessage(errors, 'menu')).toBe('No Razorpay account is linked yet');
  });

  it('names a dish refusal on Food Settings, however deep it is filed', () => {
    const errors = {
      offers_food: undefined,
      food_menu: [undefined, { price: refusal('Enter a price of at least 1') }],
    };
    expect(hiddenFoodErrorMessage(errors, 'settings')).toBe('Enter a price of at least 1');
  });

  it('reads a list-level refusal filed under root', () => {
    const errors = { food_menu: { root: refusal('A menu can list at most 10 items.') } };
    expect(hiddenFoodErrorMessage(errors, 'settings')).toBe('A menu can list at most 10 items.');
  });

  it('names nothing when every refusal is on the page itself', () => {
    expect(hiddenFoodErrorMessage({ food_menu: [{ name: refusal('Give this menu item a name') }] }, 'menu')).toBeNull();
    expect(hiddenFoodErrorMessage({ gstin: refusal('Enter a valid GSTIN') }, 'settings')).toBeNull();
    expect(hiddenFoodErrorMessage({}, 'menu')).toBeNull();
  });

  it('skips empty messages and never reads into the field element', () => {
    const errors = {
      food_tables: { type: 'custom', message: '', ref: { message: 'not a refusal' } },
      food_licences: { message: 7 },
    };
    expect(hiddenFoodErrorMessage(errors, 'menu')).toBeNull();
  });
});

describe('hiddenFoodErrorKey', () => {
  it('points the Food Menu at Food Settings, and Food Settings at the Food Menu', () => {
    expect(hiddenFoodErrorKey('menu')).toBe('venueFoodOwner.menu.fixInSettings');
    expect(hiddenFoodErrorKey('settings')).toBe('venueFoodOwner.menu.fixInMenu');
  });
});
