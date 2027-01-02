import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import {
  blankFoodLicences,
  type FoodFormPart,
  type FoodMenuConfig,
  type FoodMenuVenue,
  type VenueFoodItem,
} from '@duncit/utils';

import { FoodMenuForm } from '@/components/venue-food-desk/menu/FoodMenuForm';
import { foodMenuTextValues } from '@/components/venue-food-desk/menu/foodMenuText';
import { saveFoodMenu, saveFoodSetup } from '@/services/venue-food-menu';
import { renderWithProviders } from '@/utils/test-utils';

// Finance's currency, the save request, the sticker request, the photo upload
// and the ordering block are all outside what this spec checks: that the Food
// Menu draws the dishes, Food Settings the rest, and both save the whole venue.
jest.mock('@/hooks/usePublicFinance', () => ({
  usePublicFinance: () => ({ currency: '$', gstPct: 0 }),
}));
jest.mock('@/services/venue-food-menu', () => ({
  saveFoodMenu: jest.fn(),
  saveFoodSetup: jest.fn(),
}));
jest.mock('@/components/public-page/publicPageRequests', () => ({
  fetchTableStickersBase64: jest.fn(),
  shareBase64File: jest.fn(),
}));
jest.mock('@/components/create-pod/MediaUploadField', () => ({ MediaUploadField: () => null }));
jest.mock('@/components/venue-food-desk/menu/FoodMenuOrdering', () => ({
  FoodMenuOrdering: () => null,
}));

const CONFIG: FoodMenuConfig = {
  food_diets: ['VEG', 'NON_VEG'],
  food_spice_levels: ['NONE', 'MILD'],
  food_menu_limit: 10,
  food_image_limit: 4,
  food_price_max: 10000,
  food_discount_max_pct: 50,
  food_video_limit: 2,
  food_table_limit: 20,
};

const DISH: VenueFoodItem = {
  id: 'd1',
  name: 'Paneer Tikka',
  description: '',
  category: 'Starters',
  price: 80,
  images: [],
  diet: 'VEG',
  spice_level: 'MILD',
  is_available: true,
  original_price: 100,
  saving_display: 'AMOUNT',
};

const venue = (over: Partial<FoodMenuVenue> = {}): FoodMenuVenue => ({
  id: 'v1',
  venue_name: 'Sunset Cafe',
  status: 'APPROVED',
  offers_food: true,
  food_menu: [DISH],
  food_licences: { ...blankFoodLicences, fssai_number: '12345678901234' },
  food_tables: ['1', '2'],
  food_ordering: {
    enabled: false,
    razorpay_integration_id: 'rzp-1',
    razorpay_linked: true,
    discount_pct: 0,
    tax_override: false,
  },
  ...over,
});

const mount = (part: FoodFormPart, over: Partial<FoodMenuVenue> = {}, config = CONFIG) => {
  const onSaved = jest.fn();
  const view = renderWithProviders(
    <FoodMenuForm venue={venue(over)} config={config} part={part} onSaved={onSaved} />,
  );
  return { onSaved, ...view };
};

const openSections = () => {
  fireEvent.press(screen.getByTestId('food-row-licences'));
  fireEvent.press(screen.getByTestId('food-row-tables'));
};

const stickers = () => screen.getByTestId('food-menu-table-stickers');

const SAVED_INPUT = {
  offers_food: true,
  food_menu: [
    {
      id: 'd1',
      name: 'Paneer Tikka',
      description: '',
      category: 'Starters',
      price: 80,
      images: [],
      diet: 'VEG',
      spice_level: 'MILD',
      is_available: true,
      videos: [],
      original_price: 100,
      saving_display: 'AMOUNT',
    },
  ],
  food_ordering: {
    enabled: false,
    razorpay_integration_id: 'rzp-1',
    discount_pct: 0,
    tax_override: false,
  },
  food_licences: { ...blankFoodLicences, fssai_number: '12345678901234' },
  food_tables: ['1', '2'],
};

// Each test counts its own save requests, so none carries over from the one before.
beforeEach(() => {
  jest.clearAllMocks();
});

describe('FoodMenuForm on Food Settings', () => {
  it('shows the food switch, the licences and the saved tables, and no dishes', () => {
    mount('settings');
    expect(screen.getByTestId('food-row-licences')).toHaveTextContent(/FSSAI licence/);
    expect(screen.getByTestId('food-row-ordering')).toHaveTextContent(
      /Orders from the venue QR are off/,
    );
    expect(screen.getByTestId('food-row-tables')).toHaveTextContent(/2 tables/);
    expect(screen.queryByTestId('food-menu-licences')).toBeNull();
    openSections();

    expect(screen.getByTestId('food-menu-offers-food')).toBeOnTheScreen();
    expect(screen.getByTestId('food-menu-licences')).toBeOnTheScreen();
    expect(screen.getByTestId('field-food_licences.fssai_number')).toHaveProp(
      'value',
      '12345678901234',
    );
    expect(screen.getByTestId('field-food_tables')).toHaveProp('value', '1, 2');
    expect(stickers().props['aria-disabled']).toBe(false);
    expect(screen.queryByTestId('food-dish-0')).toBeNull();
    expect(screen.queryByTestId('food-menu-add')).toBeNull();
  });

  it('holds the stickers while the venue has no saved tables', () => {
    const { rerender } = mount('settings', { food_tables: [] });
    openSections();
    expect(stickers().props['aria-disabled']).toBe(true);

    rerender(
      <FoodMenuForm
        venue={venue({ food_tables: null })}
        config={CONFIG}
        part="settings"
        onSaved={jest.fn()}
      />,
    );
    expect(stickers().props['aria-disabled']).toBe(true);
  });

  it('keeps only the switch while the venue serves no food', () => {
    mount('settings', { offers_food: false });
    expect(screen.getByTestId('food-menu-offers-food')).toBeOnTheScreen();
    expect(screen.queryByTestId('food-menu-licences')).toBeNull();
    expect(screen.queryByTestId('food-menu-tables')).toBeNull();
  });

  it('saves the whole venue, dishes untouched, and says the settings were saved', async () => {
    const saved = venue({ food_tables: ['1', '2', 'Patio'] });
    jest.mocked(saveFoodMenu).mockResolvedValueOnce(saved);
    const { onSaved } = mount('settings');
    openSections();

    fireEvent.press(screen.getByTestId('food-menu-save'));

    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(saved));
    expect(saveFoodMenu).toHaveBeenCalledWith('v1', SAVED_INPUT);
    expect(screen.getByTestId('food-menu-notice')).toHaveTextContent('Food settings saved');
    expect(screen.getByTestId('field-food_tables')).toHaveProp('value', '1, 2, Patio');
  });

  it('names a refusal on a dish, which this screen does not show, and saves nothing', async () => {
    const { onSaved } = mount('settings', { food_menu: [{ ...DISH, name: '' }] });

    fireEvent.press(screen.getByTestId('food-menu-save'));

    const notice = await screen.findByTestId('food-menu-notice');
    expect(notice).toHaveTextContent('Check the Food Menu first: Give this menu item a name');
    expect(notice).toHaveProp('role', 'alert');
    expect(saveFoodMenu).not.toHaveBeenCalled();
    expect(onSaved).not.toHaveBeenCalled();
  });
});

describe('Food Settings section rows', () => {
  it('counts one table, names both licences and says ordering is on, and folds again', () => {
    mount('settings', {
      food_tables: ['Patio'],
      food_licences: {
        ...blankFoodLicences,
        fssai_number: '12345678901234',
        liquor_licence_number: 'L-1',
      },
      food_ordering: { enabled: true, razorpay_linked: true, discount_pct: 0, tax_override: false },
    });

    expect(screen.getByTestId('food-row-licences')).toHaveTextContent(
      /FSSAI licence · Liquor licence/,
    );
    expect(screen.getByTestId('food-row-ordering')).toHaveTextContent(
      /Orders from the venue QR are on/,
    );
    expect(screen.getByTestId('food-row-tables')).toHaveTextContent(/1 table/);

    openSections();
    expect(screen.getByTestId('food-menu-tables')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('food-row-tables'));
    expect(screen.queryByTestId('food-menu-tables')).toBeNull();
  });

  it('opens the row holding a refused field', async () => {
    mount('settings', { food_licences: { ...blankFoodLicences, fssai_number: '12' } });

    fireEvent.press(screen.getByTestId('food-menu-save'));

    expect(await screen.findByTestId('field-food_licences.fssai_number')).toBeOnTheScreen();
    expect(screen.queryByTestId('food-menu-tables')).toBeNull();
    expect(saveFoodMenu).not.toHaveBeenCalled();
  });
});

describe('FoodMenuForm on the Food Menu', () => {
  it('shows the dishes with the price preview in Finance currency, and none of the settings', () => {
    mount('menu');

    expect(screen.getByTestId('food-item-price-dish-0')).toHaveTextContent('$80');
    expect(screen.getByTestId('food-item-original-price-dish-0')).toHaveTextContent('$100');
    expect(screen.getByTestId('food-item-saving-dish-0')).toHaveTextContent('$20 off');
    expect(screen.getByTestId('food-menu-add')).toHaveTextContent('Add menu item');
    expect(screen.queryByTestId('food-menu-offers-food')).toBeNull();
    expect(screen.queryByTestId('food-menu-licences')).toBeNull();
    expect(screen.queryByTestId('food-menu-tables')).toBeNull();
  });

  it("opens the dish's MRP as the text the input edits", () => {
    mount('menu');

    fireEvent.press(screen.getByTestId('food-dish-0-edit'));
    expect(screen.getByTestId('field-food_menu.0.original_price')).toHaveProp('value', '100');
    expect(screen.getByTestId('food-dish-saving-display-AMOUNT')).toHaveProp('aria-checked', true);
  });

  it('adds a blank dish in the sheet and drops it again when the new dish is cancelled', () => {
    mount('menu');

    fireEvent.press(screen.getByTestId('food-menu-add'));
    expect(screen.getByTestId('food-dish-sheet-title')).toHaveTextContent('Menu item 2');
    expect(screen.getByTestId('food-dish-1')).toBeOnTheScreen();
    expect(screen.getByTestId('field-food_menu.1.name')).toHaveProp('value', '');

    fireEvent.press(screen.getByTestId('food-dish-cancel'));
    expect(screen.queryByTestId('food-dish-sheet')).toBeNull();
    expect(screen.queryByTestId('food-dish-1')).toBeNull();
    expect(screen.getByTestId('food-dish-0')).toBeOnTheScreen();
  });

  it('keeps a listed dish when its sheet is cancelled', () => {
    mount('menu');

    fireEvent.press(screen.getByTestId('food-dish-0-edit'));
    fireEvent.press(screen.getByTestId('food-dish-cancel'));

    expect(screen.queryByTestId('food-dish-sheet')).toBeNull();
    expect(screen.getByTestId('food-dish-0')).toBeOnTheScreen();
  });

  it('removes a dish, then shows the empty menu note and "Add your first dish"', () => {
    mount('menu');
    expect(screen.queryByTestId('food-menu-empty')).toBeNull();

    fireEvent.press(screen.getByTestId('food-dish-0-remove'));

    expect(screen.queryByTestId('food-dish-0')).toBeNull();
    expect(screen.getByTestId('food-menu-empty')).toHaveTextContent('No menu items yet.');
    expect(screen.getByTestId('food-menu-add')).toHaveTextContent('Add your first dish');
  });

  it('holds the add button and names the cap once the menu is full', () => {
    mount('menu', {}, { ...CONFIG, food_menu_limit: 1 });

    expect(screen.getByText('A menu can list at most 1 items.')).toBeOnTheScreen();
    expect(screen.getByTestId('food-menu-add').props['aria-disabled']).toBe(true);
  });

  it("saves the owner's menu with the account it already has, then shows the server's copy", async () => {
    const saved = venue({ food_menu: [DISH, { ...DISH, id: 'd2', name: 'Chai' }] });
    jest.mocked(saveFoodMenu).mockResolvedValueOnce(saved);
    const { onSaved } = mount('menu');

    fireEvent.press(screen.getByTestId('food-menu-save'));

    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(saved));
    expect(saveFoodMenu).toHaveBeenCalledWith('v1', SAVED_INPUT);
    const notice = screen.getByTestId('food-menu-notice');
    expect(notice).toHaveTextContent('Food menu saved');
    expect(notice).toHaveProp('role', 'status');
    expect(screen.getByTestId('food-dish-1')).toBeOnTheScreen();
  });

  it('names a refusal in Food Settings, which this screen does not show, and saves nothing', async () => {
    // Ordering is on with no Razorpay account linked: Food Settings has to fix it.
    const { onSaved } = mount('menu', {
      food_ordering: {
        enabled: true,
        razorpay_linked: false,
        discount_pct: 0,
        tax_override: false,
      },
    });

    fireEvent.press(screen.getByTestId('food-menu-save'));

    expect(await screen.findByTestId('food-menu-notice')).toHaveTextContent(
      'Check Food Settings first: Pick a Razorpay account before taking food orders',
    );
    expect(saveFoodMenu).not.toHaveBeenCalled();
    expect(onSaved).not.toHaveBeenCalled();
  });

  it('leaves a refusal on a dish to the dish card, with no notice', async () => {
    mount('menu', { food_menu: [{ ...DISH, name: '' }] });

    fireEvent.press(screen.getByTestId('food-menu-save'));

    expect(await screen.findByTestId('food-dish-0-error')).toHaveTextContent(
      'Give this menu item a name',
    );
    expect(screen.queryByTestId('food-menu-notice')).toBeNull();
    expect(saveFoodMenu).not.toHaveBeenCalled();
  });

  it('keeps what was typed and shows the refusal when the save fails', async () => {
    jest.mocked(saveFoodMenu).mockRejectedValueOnce(new Error('Venue is not approved'));
    const { onSaved } = mount('menu');

    fireEvent.press(screen.getByTestId('food-menu-save'));

    const notice = await screen.findByTestId('food-menu-notice');
    expect(notice).toHaveTextContent('Venue is not approved');
    expect(notice).toHaveProp('role', 'alert');
    expect(onSaved).not.toHaveBeenCalled();
    expect(screen.getByTestId('food-dish-0')).toBeOnTheScreen();
    expect(screen.getByTestId('food-menu-save').props['aria-disabled']).toBe(false);
  });
});

describe('FoodMenuForm before the venue is approved', () => {
  it('shows the dishes with the settings and saves them with the venue setup', async () => {
    const saved = venue({ status: 'SUBMITTED' });
    jest.mocked(saveFoodSetup).mockResolvedValueOnce(saved);
    const { onSaved } = mount('all', { status: 'SUBMITTED' });

    expect(screen.getByTestId('food-menu-offers-food')).toBeOnTheScreen();
    expect(screen.getByTestId('food-dish-0')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('food-menu-save'));

    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(saved));
    expect(saveFoodSetup).toHaveBeenCalledWith('v1', SAVED_INPUT);
    expect(saveFoodMenu).not.toHaveBeenCalled();
    expect(screen.getByTestId('food-menu-notice')).toHaveTextContent('Food settings saved');
  });
});

describe('foodMenuTextValues', () => {
  it('turns every dish price and MRP into input text, a missing MRP into an empty box', () => {
    const values = foodMenuTextValues(
      venue({ food_menu: [DISH, { ...DISH, id: 'd2', price: 45.5, original_price: null }] }),
    );

    expect(values.food_menu.map((dish) => [dish.price, dish.original_price])).toEqual([
      ['80', '100'],
      ['45.5', ''],
    ]);
  });
});
