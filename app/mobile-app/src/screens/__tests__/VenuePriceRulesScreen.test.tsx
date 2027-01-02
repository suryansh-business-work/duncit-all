import { act, fireEvent, screen, waitFor, within } from '@testing-library/react-native';

import {
  PriceRuleMode,
  PriceRuleType,
  VenuePricingModel,
  type VenuePricingInput,
} from '@/generated/graphql/graphql';
import type { SavedPricing, SavedRule } from '@/forms/venue-pricing';
import { useVenuePricing } from '@/hooks/useVenuePricing';
import { useVenuesWithSettings } from '@/hooks/useVenuesWithSettings';
import { VenuePriceRulesScreen } from '@/screens/VenueSetupScreens/VenuePriceRulesScreen';
import { renderWithProviders } from '@/utils/test-utils';

jest.mock('@/components/AppHeader', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { View: V } = require('react-native');
  return { AppHeader: () => <V testID="app-header-stub" /> };
});
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ canGoBack: () => true, goBack: jest.fn() }),
}));
// The native date picker cannot run here; the stub reports the date the test picks.
let mockPick = new Date(2031, 1, 15);
jest.mock('@/components/venue-availability/DateTimePickerField', () => {
  const { Pressable: P } = jest.requireActual('react-native');
  return {
    DateTimePickerField: ({
      testID,
      onChange,
    }: {
      testID: string;
      onChange: (d: Date) => void;
    }) => <P testID={testID} onPress={() => onChange(mockPick)} />,
  };
});
jest.mock('@/hooks/useVenuesWithSettings', () => ({ useVenuesWithSettings: jest.fn() }));
jest.mock('@/hooks/useVenuePricing', () => ({ useVenuePricing: jest.fn() }));
const mockedVenues = useVenuesWithSettings as jest.Mock;
const mockedPricing = useVenuePricing as jest.Mock;

const rule = (over: Partial<SavedRule>): SavedRule => ({
  type: PriceRuleType.WeekdaySurcharge,
  label: 'Weekend',
  days: [6, 0],
  dates: [],
  from: null,
  to: null,
  mode: PriceRuleMode.Percent,
  value: 10,
  ...over,
});
const pricingWith = (price_rules: SavedRule[]): SavedPricing => ({
  model: VenuePricingModel.PerPax,
  configured: true,
  base_rate: 300,
  min_pax: 1,
  max_pax: 0,
  min_hours: 1,
  max_hours: 0,
  booking_increment_minutes: 60,
  slots: [],
  operating_hours: [],
  price_rules,
  deposit: 100,
  cleaning_fee: 50,
  pet_fee: 25,
  gst_enabled: false,
  blocked_dates: ['2031-01-01'],
});
const valentine = rule({
  type: PriceRuleType.DateOverride,
  label: 'Valentine',
  days: [],
  dates: ['2031-02-14'],
  mode: PriceRuleMode.Flat,
  value: 500,
});
const saved = pricingWith([rule({}), valentine]);

const venue = {
  id: 'v1',
  venue_name: 'Blue Cafe',
  city: 'Pune',
  status: 'APPROVED',
  settings: {
    holidays: [],
    operating_hours: { open: '10:00', close: '22:00' },
    weekly_off_days: [],
  },
};
const refetchPricing = jest.fn();
const savePricing = jest.fn();
const pricingState = (over: Record<string, unknown> = {}) => ({
  pricing: saved,
  isLoading: false,
  error: null,
  refetch: refetchPricing,
  save: savePricing,
  ...over,
});

const pressSave = () =>
  act(async () => {
    fireEvent.press(screen.getByTestId('venue-price-rules-save'));
  });
const sentInput = (): VenuePricingInput => savePricing.mock.calls[0][0];

beforeEach(() => {
  jest.clearAllMocks();
  mockPick = new Date(2031, 1, 15);
  refetchPricing.mockResolvedValue(undefined);
  savePricing.mockResolvedValue(undefined);
  mockedPricing.mockReturnValue(pricingState());
  mockedVenues.mockReturnValue({
    venues: [venue],
    venue,
    venueId: 'v1',
    selectVenue: jest.fn(),
    isLoading: false,
    error: null,
    refetch: jest.fn(),
  });
});

describe('VenuePriceRulesScreen — loading the pricing', () => {
  it("reads the picked venue's pricing and shows a spinner until it lands", () => {
    mockedPricing.mockReturnValue(pricingState({ pricing: null, isLoading: true }));
    renderWithProviders(<VenuePriceRulesScreen />);
    expect(mockedPricing).toHaveBeenCalledWith('v1');
    expect(screen.getByTestId('venue-price-rules-screen-title')).toHaveTextContent('Price Rules');
    expect(screen.getByTestId('venue-price-rules-loading')).toBeOnTheScreen();
    expect(screen.queryByTestId('venue-price-rules-card')).toBeNull();
  });

  it("words a failed read with the server's message and reads again on Try again", () => {
    mockedPricing.mockReturnValue(pricingState({ pricing: null, error: 'Venue not found' }));
    renderWithProviders(<VenuePriceRulesScreen />);
    expect(screen.getByTestId('venue-price-rules-load-error')).toHaveTextContent('Venue not found');
    fireEvent.press(screen.getByTestId('venue-price-rules-load-error-retry'));
    expect(refetchPricing).toHaveBeenCalledTimes(1);
  });

  it('falls back to its own words when the read failed without a message', () => {
    mockedPricing.mockReturnValue(pricingState({ pricing: null }));
    renderWithProviders(<VenuePriceRulesScreen />);
    expect(screen.getByTestId('venue-price-rules-load-error')).toHaveTextContent(
      'Could not load this venue. Try again.',
    );
  });
});

describe('VenuePriceRulesScreen — rules and date overrides', () => {
  it('lists the weekday rule and the date override apart, with Save off until a change', () => {
    renderWithProviders(<VenuePriceRulesScreen />);
    expect(screen.getByTestId('venue-pricing-rule-0')).toBeOnTheScreen();
    expect(screen.queryByTestId('venue-pricing-rule-1')).toBeNull();
    expect(screen.getByTestId('field-overrides.0.label').props.value).toBe('Valentine');
    expect(screen.getByTestId('price-override-0-dates-2031-02-14')).toBeOnTheScreen();
    expect(screen.getByTestId('price-override-0-mode-FLAT').props['aria-checked']).toBe(true);
    expect(screen.getByTestId('venue-price-rules-save')).toBeDisabled();
  });

  it('keeps the rules and the date overrides in a card each, the overrides under a heading', () => {
    renderWithProviders(<VenuePriceRulesScreen />);
    const rules = screen.getByTestId('venue-price-rules-list');
    const overrides = screen.getByTestId('venue-price-overrides-card');
    expect(rules).toContainElement(screen.getByTestId('venue-pricing-rule-0'));
    expect(rules).not.toContainElement(screen.getByTestId('price-overrides-add'));
    expect(overrides).toContainElement(screen.getByTestId('price-overrides-add'));
    expect(within(overrides).getByRole('heading', { name: 'Date override' })).toBeOnTheScreen();
  });

  it('adds a picked date once and saves only the rules, the rest of the pricing as saved', async () => {
    renderWithProviders(<VenuePriceRulesScreen />);
    fireEvent.press(screen.getByTestId('price-override-0-dates-picker'));
    fireEvent.press(screen.getByTestId('price-override-0-dates-picker'));
    expect(screen.getAllByTestId('price-override-0-dates-2031-02-15')).toHaveLength(1);
    await pressSave();
    await waitFor(() => expect(screen.getByTestId('venue-price-rules-saved')).toBeOnTheScreen());
    const input = sentInput();
    expect(input).toMatchObject({ deposit: 100, cleaning_fee: 50, blocked_dates: ['2031-01-01'] });
    expect(input.price_rules).toEqual([
      expect.objectContaining({
        type: PriceRuleType.WeekdaySurcharge,
        label: 'Weekend',
        value: 10,
      }),
      {
        type: PriceRuleType.DateOverride,
        label: 'Valentine',
        days: [],
        dates: ['2031-02-14', '2031-02-15'],
        from: null,
        to: null,
        mode: PriceRuleMode.Flat,
        value: 500,
      },
    ]);
  });

  it('asks for a date when an override has none, and sends nothing', async () => {
    renderWithProviders(<VenuePriceRulesScreen />);
    fireEvent.press(screen.getByTestId('price-override-0-dates-2031-02-14'));
    expect(screen.getByTestId('price-override-0-dates-none')).toBeOnTheScreen();
    await pressSave();
    await waitFor(() =>
      expect(screen.getByTestId('price-override-0-dates-error')).toHaveTextContent(
        'Pick at least one date',
      ),
    );
    expect(savePricing).not.toHaveBeenCalled();
  });

  it('holds the save while a weekday rule is invalid', async () => {
    renderWithProviders(<VenuePriceRulesScreen />);
    fireEvent.changeText(screen.getByTestId('field-rules.0.value'), 'abc');
    await pressSave();
    await waitFor(() => expect(screen.getByText('Enter a value')).toBeOnTheScreen());
    expect(savePricing).not.toHaveBeenCalled();
  });

  it('adds a blank override, switches its mode, and removes the first one', async () => {
    renderWithProviders(<VenuePriceRulesScreen />);
    fireEvent.press(screen.getByTestId('price-overrides-add'));
    expect(screen.getByTestId('price-override-1-dates-none')).toBeOnTheScreen();
    expect(screen.getByTestId('price-override-1-mode-PERCENT').props['aria-checked']).toBe(true);
    fireEvent.press(screen.getByTestId('price-override-1-mode-FLAT'));
    expect(screen.getByTestId('price-override-1-mode-FLAT').props['aria-checked']).toBe(true);
    fireEvent.press(screen.getByTestId('price-override-0-remove'));
    expect(screen.queryByTestId('price-override-1')).toBeNull();
    expect(screen.getByTestId('field-overrides.0.label').props.value).toBe('');
    expect(screen.getByTestId('venue-price-rules-save')).toBeEnabled();
  });

  it("words the server's refusal and keeps the edit", async () => {
    savePricing.mockRejectedValueOnce(new Error('Pricing is locked'));
    renderWithProviders(<VenuePriceRulesScreen />);
    fireEvent.press(screen.getByTestId('price-override-0-dates-picker'));
    await pressSave();
    await waitFor(() =>
      expect(screen.getByTestId('venue-price-rules-error')).toHaveTextContent('Pricing is locked'),
    );
    expect(screen.queryByTestId('venue-price-rules-saved')).toBeNull();
    expect(screen.getByTestId('price-override-0-dates-2031-02-15')).toBeOnTheScreen();
  });

  it('shows the re-read pricing once a save comes back', () => {
    const { rerender } = renderWithProviders(<VenuePriceRulesScreen />);
    fireEvent.press(screen.getByTestId('price-override-0-dates-picker'));
    mockedPricing.mockReturnValue(pricingState({ pricing: pricingWith([rule({})]) }));
    rerender(<VenuePriceRulesScreen />);
    expect(screen.queryByTestId('price-override-0')).toBeNull();
    expect(screen.getByTestId('venue-price-rules-save')).toBeDisabled();
  });
});
