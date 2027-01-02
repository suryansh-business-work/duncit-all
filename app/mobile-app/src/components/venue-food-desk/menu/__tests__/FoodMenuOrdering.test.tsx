import { useEffect } from 'react';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { useForm } from 'react-hook-form';
import type {
  FoodMenuConfig,
  FoodMenuFormValues,
  FoodMenuVenue,
  VenueFoodItem,
} from '@duncit/utils';

import { FoodMenuOrdering } from '@/components/venue-food-desk/menu/FoodMenuOrdering';
import { foodMenuTextValues } from '@/components/venue-food-desk/menu/foodMenuText';
import { useBrandIntegrations, type PartnerIntegration } from '@/hooks/useBrandIntegrations';
import { renderWithProviders } from '@/utils/test-utils';

jest.mock('@/hooks/useBrandIntegrations', () => ({ useBrandIntegrations: jest.fn() }));
// The credentials form has its own suite; here it only has to send its values.
jest.mock('@/components/brand-integrations/ConnectionForm', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { Text } = require('react-native');
  return {
    ConnectionForm: ({ onSave }: { onSave: (values: unknown) => void }) => (
      <Text testID="connection-save" onPress={() => onSave({ label: 'New' })}>
        save
      </Text>
    ),
  };
});

type Integrations = ReturnType<typeof useBrandIntegrations>;

/** Only what the picker reads of a saved connection. */
const account = (id: string, label: string, status: object, provider = 'RAZORPAY') =>
  ({ id, label, provider, status, brands: [] }) as unknown as PartnerIntegration;

const LIVE = account('rzp-1', 'Cafe live', { connected: true, live_mode: true });
const TEST_KEY = account('rzp-2', 'Cafe test', { connected: true, live_mode: false });
const REFUSED = account('rzp-3', 'Old key', { connected: false, message: 'Key was revoked' });
const UNCHECKED = account('rzp-4', 'New key', { connected: false, message: null });
const SHIPPING = account('sr-1', 'Courier', { connected: true }, 'SHIPROCKET');

const mockIntegrations = (over: Partial<Integrations> = {}) => {
  const save = jest.fn<Promise<null>, Parameters<Integrations['save']>>();
  const state = {
    connections: [LIVE, TEST_KEY, REFUSED, UNCHECKED, SHIPPING],
    isLoading: false,
    error: null,
    saving: false,
    save,
    ...over,
  };
  jest.mocked(useBrandIntegrations).mockReturnValue(state as unknown as Integrations);
  return { save };
};

beforeEach(() => {
  mockIntegrations();
});

const CONFIG: FoodMenuConfig = {
  food_diets: ['VEG'],
  food_spice_levels: ['NONE'],
  food_menu_limit: 10,
  food_image_limit: 4,
  food_price_max: 10000,
  food_discount_max_pct: 30,
  food_video_limit: 2,
  food_table_limit: 20,
};

const DISH: VenueFoodItem = {
  id: 'd1',
  name: 'Masala Dosa',
  description: '',
  category: 'Mains',
  price: 120,
  images: [],
  diet: 'VEG',
  spice_level: 'NONE',
  is_available: true,
};

const venue = (over: Partial<FoodMenuVenue> = {}): FoodMenuVenue => ({
  id: 'v1',
  venue_name: 'Sunset Cafe',
  status: 'APPROVED',
  offers_food: true,
  food_menu: [DISH],
  food_ordering: {
    enabled: false,
    razorpay_integration_id: 'rzp-1',
    razorpay_linked: true,
    discount_pct: 10,
    tax_override: false,
    tax_mode: 'INCLUSIVE',
    gst_pct: 5,
  },
  ...over,
});

interface HarnessProps {
  source: FoodMenuVenue;
  savedGstin?: string;
  approved?: boolean;
  /** The menu rules' refusal on the ordering switch, as the form would raise it. */
  enabledError?: string;
  /** The tax rules' refusal on the GST mode. */
  taxModeError?: string;
}

function Harness({
  source,
  savedGstin = '',
  approved = true,
  enabledError,
  taxModeError,
}: Readonly<HarnessProps>) {
  const { control, setError } = useForm<FoodMenuFormValues>({
    defaultValues: foodMenuTextValues(source),
  });
  useEffect(() => {
    if (enabledError) setError('food_ordering.enabled', { message: enabledError });
    if (taxModeError) setError('food_ordering.tax_mode', { message: taxModeError });
  }, [enabledError, taxModeError, setError]);
  return (
    <FoodMenuOrdering
      control={control}
      config={CONFIG}
      savedGstin={savedGstin}
      approved={approved}
    />
  );
}

const orderingSwitch = () => screen.getByTestId('food-menu-ordering-enabled-switch');

afterEach(() => {
  jest.restoreAllMocks();
});

describe('FoodMenuOrdering', () => {
  it('shows the picked account and lets ordering be switched on with an available dish', () => {
    renderWithProviders(<Harness source={venue()} />);

    expect(screen.getByTestId('food-menu-razorpay-trigger')).toHaveTextContent('Cafe live', {
      exact: false,
    });
    expect(
      screen.getByText('Guests scan your venue QR, order from the menu and pay online.'),
    ).toBeOnTheScreen();
    expect(orderingSwitch().props.disabled).toBe(false);
    expect(screen.getByTestId('field-food_ordering.discount_pct')).toHaveProp('value', '10');
    expect(
      screen.getByText('Taken off every order placed from the QR. 0 to 30.'),
    ).toBeOnTheScreen();

    fireEvent(orderingSwitch(), 'valueChange', true);
    expect(orderingSwitch().props.value).toBe(true);
  });

  it('locks the switch while no account is picked', () => {
    renderWithProviders(
      <Harness
        source={venue({
          food_ordering: {
            enabled: false,
            razorpay_linked: false,
            discount_pct: 0,
            tax_override: false,
          },
        })}
      />,
    );

    expect(screen.getByTestId('food-menu-razorpay-trigger')).toHaveTextContent('No account', {
      exact: false,
    });
    expect(
      screen.getByText(
        'Pick a connected Razorpay account and keep at least one menu item available first.',
      ),
    ).toBeOnTheScreen();
    expect(orderingSwitch().props.disabled).toBe(true);
  });

  it('keeps an already-open switch usable so ordering can always be turned off', () => {
    renderWithProviders(
      <Harness
        source={venue({
          food_menu: [{ ...DISH, is_available: false }],
          food_ordering: {
            enabled: true,
            razorpay_linked: true,
            discount_pct: 0,
            tax_override: false,
          },
        })}
      />,
    );

    expect(orderingSwitch().props.disabled).toBe(false);
    fireEvent(orderingSwitch(), 'valueChange', false);
    expect(orderingSwitch().props.value).toBe(false);
  });

  it("shows the rules' refusal on the switch in place of its hint", () => {
    renderWithProviders(
      <Harness source={venue()} enabledError="Keep at least one menu item available" />,
    );

    expect(screen.getByText('Keep at least one menu item available')).toBeOnTheScreen();
    expect(
      screen.queryByText('Guests scan your venue QR, order from the menu and pay online.'),
    ).toBeNull();
  });

  it('lists only Razorpay accounts, and picks only one that passed its check', () => {
    renderWithProviders(<Harness source={venue()} />);
    fireEvent.press(screen.getByTestId('food-menu-razorpay-trigger'));

    expect(screen.getByTestId('food-menu-razorpay-option-rzp-1')).toHaveTextContent(/Live mode/);
    expect(screen.getByTestId('food-menu-razorpay-option-rzp-2')).toHaveTextContent(/Test mode/);
    expect(screen.getByTestId('food-menu-razorpay-option-rzp-4')).toHaveTextContent(
      /Not connected/,
    );
    expect(screen.queryByTestId('food-menu-razorpay-option-sr-1')).toBeNull();

    const refused = screen.getByTestId('food-menu-razorpay-option-rzp-3');
    expect(refused).toHaveTextContent(/Key was revoked/);
    expect(refused).toHaveProp('aria-disabled', true);
    fireEvent.press(refused);
    expect(screen.getByTestId('food-menu-razorpay-sheet')).toBeOnTheScreen();

    fireEvent.press(screen.getByTestId('food-menu-razorpay-option-rzp-2'));
    expect(screen.getByTestId('food-menu-razorpay-trigger')).toHaveTextContent('Cafe test', {
      exact: false,
    });
    expect(orderingSwitch().props.disabled).toBe(false);
  });

  it('locks ordering again when the account is taken off', () => {
    renderWithProviders(<Harness source={venue()} />);
    fireEvent.press(screen.getByTestId('food-menu-razorpay-trigger'));
    fireEvent.press(screen.getByTestId('food-menu-razorpay-option-'));
    expect(orderingSwitch().props.disabled).toBe(true);
  });

  it('adds an account in the app and picks it once it passed its check', async () => {
    const { save } = mockIntegrations();
    renderWithProviders(<Harness source={venue()} />);

    save.mockImplementationOnce((_provider, _id, _values, onSaved) => {
      onSaved?.(REFUSED);
      return Promise.resolve(null);
    });
    fireEvent.press(screen.getByTestId('food-menu-account-add'));
    fireEvent.press(screen.getByTestId('connection-save'));
    await waitFor(() => expect(screen.queryByTestId('connection-sheet')).toBeNull());
    // A key the vendor refused is saved but not picked.
    expect(screen.getByTestId('food-menu-razorpay-trigger')).toHaveTextContent(/Cafe live/);

    save.mockImplementationOnce((_provider, _id, _values, onSaved) => {
      onSaved?.(TEST_KEY);
      return Promise.resolve(null);
    });
    fireEvent.press(screen.getByTestId('food-menu-account-add'));
    act(() => {
      fireEvent.press(screen.getByTestId('connection-save'));
    });
    await waitFor(() =>
      expect(screen.getByTestId('food-menu-razorpay-trigger')).toHaveTextContent(/Cafe test/),
    );
    expect(save).toHaveBeenCalledWith('RAZORPAY', null, { label: 'New' }, expect.any(Function));
  });

  it('says why the accounts could not be read', () => {
    mockIntegrations({ connections: [], error: 'Could not load your accounts' });
    renderWithProviders(<Harness source={venue()} />);
    expect(screen.getByTestId('food-menu-account-error')).toHaveTextContent(
      'Could not load your accounts',
    );
  });

  it('asks for a first GST number with the documents before approval', () => {
    renderWithProviders(<Harness source={venue()} approved={false} />);
    expect(screen.getByTestId('food-menu-gstin-documents')).toHaveTextContent(
      'Add your GST number in the Documents section',
      { exact: false },
    );
    expect(screen.queryByTestId('field-gstin')).toBeNull();
  });

  it('lets a venue with no GST number type one', () => {
    renderWithProviders(<Harness source={venue()} />);

    const gstin = screen.getByTestId('field-gstin');
    expect(gstin).toHaveProp('editable', true);
    fireEvent.changeText(gstin, '29ABCDE1234F1Z5');
    expect(screen.getByTestId('field-gstin')).toHaveProp('value', '29ABCDE1234F1Z5');
  });

  it('shows a saved GST number locked', () => {
    renderWithProviders(
      <Harness source={venue({ gstin: '29ABCDE1234F1Z5' })} savedGstin="29ABCDE1234F1Z5" />,
    );

    expect(screen.getByTestId('field-gstin')).toHaveProp('value', '29ABCDE1234F1Z5');
    expect(screen.getByTestId('field-gstin')).toHaveProp('editable', false);
  });
});

describe('FoodMenuTaxFields', () => {
  it("shows Finance's resolved GST read-only while the venue does not override it", () => {
    renderWithProviders(<Harness source={venue()} />);

    expect(screen.getByTestId('food-menu-tax-override-switch').props.value).toBe(false);
    expect(screen.getByTestId('food-menu-tax-mode-INCLUSIVE')).toHaveProp('aria-checked', true);
    expect(screen.getByTestId('field-food_ordering.gst_pct')).toHaveProp('value', '5');
    expect(screen.getByTestId('field-food_ordering.gst_pct')).toHaveProp('editable', false);

    fireEvent.press(screen.getByTestId('food-menu-tax-mode-EXCLUSIVE'));
    expect(screen.getByTestId('food-menu-tax-mode-INCLUSIVE')).toHaveProp('aria-checked', true);
    expect(screen.getByTestId('food-menu-tax-mode-EXCLUSIVE')).toHaveProp('aria-checked', false);
  });

  it("lets the venue set its own mode and percent once it overrides Finance's default", () => {
    renderWithProviders(<Harness source={venue()} />);

    fireEvent(screen.getByTestId('food-menu-tax-override-switch'), 'valueChange', true);
    fireEvent.press(screen.getByTestId('food-menu-tax-mode-EXCLUSIVE'));

    expect(screen.getByTestId('food-menu-tax-mode-EXCLUSIVE')).toHaveProp('aria-checked', true);
    expect(screen.getByTestId('field-food_ordering.gst_pct')).toHaveProp('editable', true);
    fireEvent.changeText(screen.getByTestId('field-food_ordering.gst_pct'), '18');
    expect(screen.getByTestId('field-food_ordering.gst_pct')).toHaveProp('value', '18');
  });

  it("shows the tax rules' refusal under the GST mode", () => {
    renderWithProviders(<Harness source={venue()} taxModeError="Pick how GST is charged" />);

    expect(screen.getByTestId('food-menu-tax-mode-error')).toHaveTextContent(
      'Pick how GST is charged',
    );
  });
});

describe('FoodMenuOrdering under a section row', () => {
  function Untitled() {
    const { control } = useForm<FoodMenuFormValues>({
      defaultValues: foodMenuTextValues(venue()),
    });
    return (
      <FoodMenuOrdering control={control} config={CONFIG} savedGstin="" approved titled={false} />
    );
  }

  it('leaves its heading to the row above', () => {
    renderWithProviders(<Untitled />);

    expect(screen.getByTestId('food-menu-ordering')).toBeOnTheScreen();
    expect(screen.queryByRole('heading', { name: 'Online ordering & payments' })).toBeNull();
  });
});
