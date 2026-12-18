/**
 * Food Menu and Food Settings, as a venue owner meets them: the same editor
 * drawn as two halves. The Food Menu shows the dishes (or "Add your first
 * dish"), Food Settings everything else; each saves the whole venue and names
 * a rule broken on the other half.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ThemeProvider, createTheme } from '@mui/material/styles';
import { blankFoodLicences, type FoodFormPart, type FoodMenuConfig, type FoodMenuVenue, type VenueFoodItem } from '@duncit/utils';
import VenueFoodMenu from '../src/menu/VenueFoodMenu';
import { FOOD_MENU_CONFIG, OWNER_FOOD_MENU } from '../src/documents';

const CONFIG: FoodMenuConfig = {
  food_diets: ['VEG'],
  food_spice_levels: ['NONE'],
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
  spice_level: 'NONE',
  is_available: true,
};

const h = vi.hoisted(() => ({
  venue: null as FoodMenuVenue | null,
  save: vi.fn(),
  notify: vi.fn(),
}));

vi.mock('@apollo/client/react', async (orig) => ({
  ...(await orig<object>()),
  useQuery: (doc: unknown) => {
    if (doc === OWNER_FOOD_MENU) return { data: { myVenue: h.venue }, loading: false, refetch: vi.fn() };
    if (doc === FOOD_MENU_CONFIG) return { data: { venueRegistrationConfig: CONFIG }, loading: false, refetch: vi.fn() };
    return { data: undefined, loading: false, refetch: vi.fn() };
  },
  useMutation: () => [h.save, { loading: false }],
  useApolloClient: () => ({}),
}));
vi.mock('@duncit/dialogs', async (orig) => ({ ...(await orig<object>()), notifySuccess: h.notify }));
// The photo and licence pickers are never opened here; the real dialog keeps its tab in the URL and needs a router.
vi.mock('@duncit/media-picker', async (orig) => ({ ...(await orig<object>()), MediaPickerDialog: () => null }));

const venue = (over: Partial<FoodMenuVenue> = {}): FoodMenuVenue => ({
  id: 'v1',
  venue_name: 'Sunset Cafe',
  status: 'APPROVED',
  offers_food: true,
  food_menu: [DISH],
  food_licences: { ...blankFoodLicences, fssai_number: '12345678901234' },
  food_ordering: { enabled: false, razorpay_linked: false, discount_pct: 0, tax_override: false },
  food_tables: [],
  tax_mode: 'INCLUSIVE',
  gst_pct: 5,
  ...over,
});

const PREFIX = { all: 'mweb-venue-food-menu', menu: 'mweb-venue-food-menu', settings: 'mweb-venue-food-settings' };

const open = (part: FoodFormPart | undefined, over: Partial<FoodMenuVenue> = {}) => {
  h.venue = venue(over);
  render(
    <ThemeProvider theme={createTheme()}>
      <VenueFoodMenu
        venueId="v1"
        surface="mweb"
        mode="owner"
        account={{ kind: 'status' }}
        logger={{ debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() }}
        part={part}
        settingsAction={<button type="button">Open Food Settings</button>}
      />
    </ThemeProvider>,
  );
  return PREFIX[part ?? 'all'];
};

beforeEach(() => {
  h.save.mockReset();
  h.notify.mockReset();
});

describe('the Food Menu', () => {
  it('shows the dishes, and neither the food switch nor ordering', () => {
    const prefix = open('menu');
    expect(screen.getByTestId(`${prefix}-food-item-0-name`).querySelector('input')).toHaveValue('Paneer Tikka');
    expect(screen.queryByTestId(`${prefix}-offers-food`)).toBeNull();
    expect(screen.queryByTestId(`${prefix}-food-ordering`)).toBeNull();
    expect(screen.queryByTestId(`${prefix}-food-licences`)).toBeNull();
  });

  it('starts an empty menu at its empty line and "Add your first dish", then lists the new dish', () => {
    const prefix = open('menu', { food_menu: [] });
    expect(screen.getByTestId(`${prefix}-food-empty`)).toHaveTextContent('No menu items yet.');
    fireEvent.click(screen.getByRole('button', { name: 'Add your first dish' }));
    expect(screen.queryByTestId(`${prefix}-food-empty`)).toBeNull();
    expect(screen.getByTestId(`${prefix}-food-item-0-name`)).toBeInTheDocument();
    expect(screen.getByTestId(`${prefix}-food-add`)).toHaveTextContent('Add menu item');
  });

  it('sends a venue that serves no food to Food Settings instead of drawing a form', () => {
    const prefix = open('menu', { offers_food: false });
    expect(screen.getByTestId(`${prefix}-food-off`)).toHaveTextContent(
      'This venue does not serve food yet. Switch food on in Food Settings, then list your dishes here.',
    );
    expect(screen.getByRole('button', { name: 'Open Food Settings' })).toBeInTheDocument();
    expect(screen.queryByTestId(`${prefix}-form`)).toBeNull();
  });

  it('saves the dishes and says the menu was saved', async () => {
    h.save.mockResolvedValue({ data: { updateApprovedVenue: venue() } });
    const prefix = open('menu');
    fireEvent.click(screen.getByTestId(`${prefix}-save`));
    await waitFor(() => expect(h.notify).toHaveBeenCalledWith('Food menu saved'));
    expect(h.save.mock.calls[0][0].variables.input.food_menu).toHaveLength(1);
  });

  it('saves the barcode the counter scans, trimmed, and refuses one with a space in it', async () => {
    h.save.mockResolvedValue({ data: { updateApprovedVenue: venue() } });
    const prefix = open('menu');
    const barcode = screen.getByTestId(`${prefix}-food-item-0-barcode`).querySelector('input') as HTMLInputElement;
    fireEvent.change(barcode, { target: { value: '890 123' } });
    fireEvent.click(screen.getByTestId(`${prefix}-save`));
    await waitFor(() => expect(barcode).toHaveAttribute('aria-invalid', 'true'));
    expect(h.save).not.toHaveBeenCalled();
    fireEvent.change(barcode, { target: { value: ' 8901234567890 ' } });
    fireEvent.click(screen.getByTestId(`${prefix}-save`));
    await waitFor(() => expect(h.save).toHaveBeenCalledTimes(1));
    expect(h.save.mock.calls[0][0].variables.input.food_menu[0]).toMatchObject({ id: 'd1', barcode: '8901234567890' });
  });

  it('names a rule broken in Food Settings, and saves nothing', async () => {
    // Ordering is on with no Razorpay account linked: only Food Settings can fix that.
    const prefix = open('menu', {
      food_ordering: { enabled: true, razorpay_linked: false, discount_pct: 0, tax_override: false },
    });
    fireEvent.click(screen.getByTestId(`${prefix}-save`));
    expect(await screen.findByTestId(`${prefix}-error`)).toHaveTextContent(
      /^Check Food Settings first: No Razorpay account is linked yet/,
    );
    expect(h.save).not.toHaveBeenCalled();
  });

  it('leaves a broken dish to its own card, with no message above the form', async () => {
    const prefix = open('menu', { food_menu: [{ ...DISH, name: '' }] });
    fireEvent.click(screen.getByTestId(`${prefix}-save`));
    expect(await screen.findByText('Give this menu item a name')).toBeInTheDocument();
    expect(screen.queryByTestId(`${prefix}-error`)).toBeNull();
    expect(h.save).not.toHaveBeenCalled();
  });
});

describe('Food Settings', () => {
  it('shows the food switch, licences and ordering, and no dishes', () => {
    const prefix = open('settings');
    expect(screen.getByTestId(`${prefix}-offers-food`)).toBeInTheDocument();
    expect(screen.getByTestId(`${prefix}-food-licences`)).toBeInTheDocument();
    expect(screen.getByTestId(`${prefix}-food-ordering`)).toBeInTheDocument();
    expect(screen.queryByTestId(`${prefix}-food-add`)).toBeNull();
    expect(screen.queryByTestId(`${prefix}-food-item-0-name`)).toBeNull();
  });

  it('opens for a venue that serves no food, so food can be switched on', () => {
    const prefix = open('settings', { offers_food: false });
    expect(screen.queryByTestId(`${prefix}-food-off`)).toBeNull();
    expect(screen.getByTestId(`${prefix}-offers-food`).querySelector('input')).not.toBeChecked();
  });

  it('saves the whole venue and says the settings were saved', async () => {
    h.save.mockResolvedValue({ data: { updateApprovedVenue: venue() } });
    const prefix = open('settings');
    fireEvent.click(screen.getByTestId(`${prefix}-save`));
    await waitFor(() => expect(h.notify).toHaveBeenCalledWith('Food settings saved'));
    // The dishes this page does not show go back as they were.
    expect(h.save.mock.calls[0][0].variables.input.food_menu[0]).toMatchObject({ id: 'd1', name: 'Paneer Tikka' });
  });

  it('names a dish that breaks a rule, which only the Food Menu shows, and saves nothing', async () => {
    const prefix = open('settings', { food_menu: [{ ...DISH, name: '' }] });
    fireEvent.click(screen.getByTestId(`${prefix}-save`));
    expect(await screen.findByTestId(`${prefix}-error`)).toHaveTextContent(
      'Check the Food Menu first: Give this menu item a name',
    );
    expect(h.save).not.toHaveBeenCalled();
  });
});

describe('the whole food block (Venues console)', () => {
  it('draws the switch and the dishes together, with nothing named as hidden', async () => {
    const prefix = open(undefined, { food_menu: [{ ...DISH, name: '' }] });
    expect(screen.getByTestId(`${prefix}-offers-food`)).toBeInTheDocument();
    expect(screen.getByTestId(`${prefix}-food-item-0-name`)).toBeInTheDocument();
    fireEvent.click(screen.getByTestId(`${prefix}-save`));
    expect(await screen.findByText('Give this menu item a name')).toBeInTheDocument();
    expect(screen.queryByTestId(`${prefix}-error`)).toBeNull();
  });
});
