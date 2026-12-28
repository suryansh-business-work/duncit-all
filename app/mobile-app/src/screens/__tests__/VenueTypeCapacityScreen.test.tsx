import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';

import { VenueStatus } from '@/generated/graphql/graphql';
import { UpdateVenueSettingsDocument } from '@/graphql/venue-availability';
import {
  UpdateVenueSetupDocument,
  VenueSetupConfigDocument,
  VenueSetupDocument,
} from '@/graphql/venue-setup';
import { useVenuesWithSettings } from '@/hooks/useVenuesWithSettings';
import { VenueTypeCapacityScreen } from '@/screens/VenueSetupScreens/VenueTypeCapacityScreen';
import { graphqlRequest } from '@/services/graphql.client';
import { renderWithProviders } from '@/utils/test-utils';

jest.mock('@/components/AppHeader', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { View: V } = require('react-native');
  return { AppHeader: () => <V testID="app-header-stub" /> };
});
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ canGoBack: () => true, goBack: jest.fn() }),
}));
// The hour-chip sheet has its own suite; here a time is typed straight in.
jest.mock('@/components/venue-availability/TimePickerField', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { TextInput } = require('react-native');
  return {
    TimePickerField: (props: { testID: string; value: string; onChange: (v: string) => void }) => (
      <TextInput testID={props.testID} value={props.value} onChangeText={props.onChange} />
    ),
  };
});
jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));
jest.mock('@/hooks/useVenuesWithSettings', () => ({ useVenuesWithSettings: jest.fn() }));
const mockRequest = graphqlRequest as jest.Mock;
const mockedVenues = useVenuesWithSettings as jest.Mock;

const frameVenue = {
  id: 'v1',
  venue_name: 'Blue Cafe',
  city: 'Pune',
  status: 'SUBMITTED',
  settings: { operating_hours: { open: '10:00', close: '22:00' }, weekly_off_days: [1] },
};
const refetchVenues = jest.fn();
const frame = (over: Record<string, unknown> = {}) => ({
  venues: [frameVenue],
  venue: frameVenue,
  venueId: 'v1',
  selectVenue: jest.fn(),
  isLoading: false,
  error: null,
  refetch: refetchVenues,
  ...over,
});

let setupVenue = {
  id: 'v1',
  status: VenueStatus.Submitted,
  venue_type: 'Cafe',
  capacity_items: [{ label: 'Hall', capacity: 40 }],
  amenities: [],
  facilities: [],
  security: [],
};
const config = {
  venue_types: ['Cafe', 'Rooftop'],
  capacity_item_limit: 2,
  amenities: [],
  facilities: [],
  security: [],
  own_option_limit: 3,
  own_option_max_length: 40,
};

type Handler = (variables: Record<string, unknown>) => unknown;
let handlers: Map<unknown, Handler>;
const calls = (document: unknown) => mockRequest.mock.calls.filter(([doc]) => doc === document);

beforeEach(() => {
  jest.clearAllMocks();
  setupVenue = {
    ...setupVenue,
    status: VenueStatus.Submitted,
    venue_type: 'Cafe',
    capacity_items: [{ label: 'Hall', capacity: 40 }],
  };
  handlers = new Map<unknown, Handler>([
    [VenueSetupDocument, () => ({ myVenue: setupVenue })],
    [VenueSetupConfigDocument, () => ({ venueRegistrationConfig: config })],
    [UpdateVenueSetupDocument, () => ({ updateVenueSetup: { id: 'v1' } })],
    [UpdateVenueSettingsDocument, () => ({ updateVenueSettings: { id: 'v1' } })],
  ]);
  mockRequest.mockImplementation(async (document: unknown, variables: Record<string, unknown>) =>
    handlers.get(document)?.(variables),
  );
  mockedVenues.mockReturnValue(frame());
});

const mount = async () => {
  renderWithProviders(<VenueTypeCapacityScreen />);
  await screen.findByTestId('venue-type-capacity');
};

describe('VenueTypeCapacityScreen — type & capacity', () => {
  it('shows the venue type, its spaces and their total for the picked venue', async () => {
    await mount();
    expect(screen.getByTestId('venue-type-capacity-screen-title')).toHaveTextContent(
      'Type, Capacity & Hours',
    );
    expect(screen.getByTestId('venue-type-Cafe').props['aria-checked']).toBe(true);
    expect(screen.getByTestId('field-capacity_items.0.label').props.value).toBe('Hall');
    expect(screen.getByTestId('capacity-total')).toHaveTextContent('Total: 40');
    expect(screen.queryByTestId('venue-type-capacity-locked')).toBeNull();
    expect(calls(VenueSetupDocument)[0][1]).toEqual({ venue_id: 'v1' });
  });

  it('keeps Save off until something changes', async () => {
    await mount();
    expect(screen.getByTestId('venue-type-capacity-save')).toBeDisabled();
  });

  it('saves only the type and the spaces, then re-reads the venue', async () => {
    await mount();
    fireEvent.press(screen.getByTestId('venue-type-Rooftop'));
    fireEvent.press(screen.getByTestId('capacity-add'));
    fireEvent.changeText(screen.getByTestId('field-capacity_items.1.label'), ' Deck ');
    fireEvent.changeText(screen.getByTestId('field-capacity_items.1.capacity'), '25');
    expect(screen.getByTestId('capacity-total')).toHaveTextContent('Total: 65');
    expect(screen.getByTestId('capacity-limit')).toHaveTextContent(
      'At most 2 capacity entries are allowed.',
    );
    expect(screen.getByTestId('capacity-add')).toBeDisabled();
    fireEvent.press(screen.getByTestId('venue-type-capacity-save'));
    await waitFor(() => expect(screen.getByTestId('venue-type-capacity-saved')).toBeOnTheScreen());
    expect(calls(UpdateVenueSetupDocument)).toEqual([
      [
        UpdateVenueSetupDocument,
        {
          venue_id: 'v1',
          input: {
            venue_type: 'Rooftop',
            capacity_items: [
              { label: 'Hall', capacity: 40 },
              { label: 'Deck', capacity: 25 },
            ],
          },
        },
        { auth: true },
      ],
    ]);
    expect(calls(VenueSetupDocument)).toHaveLength(2);
    expect(screen.getByTestId('venue-type-capacity-save')).toBeDisabled();
  });

  it('refuses a row without a label or a whole capacity, and sends nothing', async () => {
    await mount();
    fireEvent.changeText(screen.getByTestId('field-capacity_items.0.label'), '  ');
    fireEvent.changeText(screen.getByTestId('field-capacity_items.0.capacity'), '2.5');
    fireEvent.press(screen.getByTestId('venue-type-capacity-save'));
    expect(
      await screen.findByText('Give this capacity a label (e.g. Banquet hall)'),
    ).toBeOnTheScreen();
    expect(screen.getByText('Capacity must be a whole number')).toBeOnTheScreen();
    expect(calls(UpdateVenueSetupDocument)).toEqual([]);
  });

  it('needs a venue type and at least one space', async () => {
    setupVenue = {
      ...setupVenue,
      venue_type: '',
      capacity_items: [{ label: 'Hall', capacity: 40 }],
    };
    await mount();
    fireEvent.press(screen.getByTestId('capacity-item-0-remove'));
    expect(screen.queryByTestId('capacity-total')).toBeNull();
    fireEvent.press(screen.getByTestId('venue-type-capacity-save'));
    expect(await screen.findByTestId('venue-type-error')).toHaveTextContent('Select a venue type');
    expect(screen.getByTestId('capacity-list-error')).toHaveTextContent(
      'Add at least one capacity entry for your venue',
    );
    expect(calls(UpdateVenueSetupDocument)).toEqual([]);
  });

  it('says why the server refused a save', async () => {
    handlers.set(UpdateVenueSetupDocument, () => {
      throw new Error('Pick one of the listed venue types');
    });
    await mount();
    fireEvent.press(screen.getByTestId('venue-type-Rooftop'));
    fireEvent.press(screen.getByTestId('venue-type-capacity-save'));
    expect(await screen.findByTestId('venue-type-capacity-error')).toHaveTextContent(
      'Pick one of the listed venue types',
    );
    expect(screen.queryByTestId('venue-type-capacity-saved')).toBeNull();
  });

  it('fixes an approved venue’s type and says so, leaving its spaces editable', async () => {
    setupVenue = { ...setupVenue, status: VenueStatus.Approved };
    await mount();
    expect(screen.getByTestId('venue-type-capacity-locked')).toBeOnTheScreen();
    expect(screen.getByTestId('venue-type-locked')).toHaveTextContent('Cafe');
    expect(screen.queryByTestId('venue-type-Rooftop')).toBeNull();
    expect(screen.getByText('Locked after approval')).toBeOnTheScreen();
    expect(screen.getByTestId('field-capacity_items.0.capacity')).toBeOnTheScreen();
  });

  it('lets a venue approved without a type pick one', async () => {
    setupVenue = { ...setupVenue, status: VenueStatus.Approved, venue_type: '' };
    await mount();
    expect(screen.queryByTestId('venue-type-capacity-locked')).toBeNull();
    fireEvent.press(screen.getByTestId('venue-type-Rooftop'));
    fireEvent.press(screen.getByTestId('venue-type-capacity-save'));
    await waitFor(() => expect(calls(UpdateVenueSetupDocument)).toHaveLength(1));
    expect(calls(UpdateVenueSetupDocument)[0][1]).toMatchObject({
      input: { venue_type: 'Rooftop' },
    });
  });
});

describe('VenueTypeCapacityScreen — loading and failures', () => {
  it('waits on the venue before drawing the card', async () => {
    handlers.set(VenueSetupDocument, () => new Promise(() => undefined));
    renderWithProviders(<VenueTypeCapacityScreen />);
    expect(screen.getByTestId('venue-type-capacity-loading')).toBeOnTheScreen();
    await waitFor(() => expect(calls(VenueSetupConfigDocument)).toHaveLength(1));
    expect(screen.queryByTestId('venue-type-capacity')).toBeNull();
  });

  it('says the venue could not load, and tries again', async () => {
    handlers.set(VenueSetupConfigDocument, () => {
      throw new Error('Network down');
    });
    renderWithProviders(<VenueTypeCapacityScreen />);
    expect(await screen.findByTestId('venue-type-capacity-load-error')).toHaveTextContent(
      'Network down',
    );
    handlers.set(VenueSetupConfigDocument, () => ({ venueRegistrationConfig: config }));
    await act(async () => {
      fireEvent.press(screen.getByTestId('venue-type-capacity-load-error-retry'));
    });
    expect(await screen.findByTestId('venue-type-capacity')).toBeOnTheScreen();
  });

  it('says so when the venue is not found', async () => {
    handlers.set(VenueSetupDocument, () => ({ myVenue: null }));
    renderWithProviders(<VenueTypeCapacityScreen />);
    expect(await screen.findByTestId('venue-type-capacity-load-error')).toHaveTextContent(
      'Could not load this venue. Try again.',
    );
  });

  it('asks for a venue first when the owner has none', () => {
    mockedVenues.mockReturnValue(frame({ venues: [], venue: null, venueId: null }));
    renderWithProviders(<VenueTypeCapacityScreen />);
    expect(screen.getByTestId('venue-type-capacity-screen-empty')).toBeOnTheScreen();
    expect(mockRequest).not.toHaveBeenCalled();
  });
});

describe('VenueTypeCapacityScreen — opening hours', () => {
  it('shows the stored window and off days, and saves them through the venue settings', async () => {
    await mount();
    expect(screen.getByTestId('opening-hours-open').props.value).toBe('10:00');
    expect(screen.getByTestId('opening-hours-off-1').props['aria-checked']).toBe(true);
    fireEvent.changeText(screen.getByTestId('opening-hours-close'), '23:30');
    fireEvent.press(screen.getByTestId('opening-hours-off-1'));
    fireEvent.press(screen.getByTestId('opening-hours-off-6'));
    fireEvent.press(screen.getByTestId('opening-hours-off-0'));
    fireEvent.press(screen.getByTestId('opening-hours-save'));
    await waitFor(() => expect(screen.getByTestId('opening-hours-saved')).toBeOnTheScreen());
    expect(calls(UpdateVenueSettingsDocument)).toEqual([
      [
        UpdateVenueSettingsDocument,
        {
          venue_doc_id: 'v1',
          input: { operating_hours: { open: '10:00', close: '23:30' }, weekly_off_days: [0, 6] },
        },
        { auth: true },
      ],
    ]);
    expect(refetchVenues).toHaveBeenCalledTimes(1);
  });

  it('refuses a closing time before the opening time, and a missing time', async () => {
    await mount();
    fireEvent.changeText(screen.getByTestId('opening-hours-close'), '09:00');
    fireEvent.changeText(screen.getByTestId('opening-hours-open'), '');
    fireEvent.press(screen.getByTestId('opening-hours-save'));
    expect(await screen.findByTestId('opening-hours-open-error')).toHaveTextContent('Pick a time');
    expect(calls(UpdateVenueSettingsDocument)).toEqual([]);
    fireEvent.changeText(screen.getByTestId('opening-hours-open'), '10:00');
    fireEvent.press(screen.getByTestId('opening-hours-save'));
    expect(await screen.findByTestId('opening-hours-close-error')).toHaveTextContent(
      'Closing time must be after opening time',
    );
    expect(calls(UpdateVenueSettingsDocument)).toEqual([]);
  });

  it('says why the hours were refused and re-reads nothing', async () => {
    handlers.set(UpdateVenueSettingsDocument, () => {
      throw new Error('');
    });
    await mount();
    fireEvent.press(screen.getByTestId('opening-hours-off-3'));
    fireEvent.press(screen.getByTestId('opening-hours-save'));
    expect(await screen.findByTestId('opening-hours-error')).toHaveTextContent(
      'Could not save. Try again.',
    );
    expect(refetchVenues).not.toHaveBeenCalled();
  });
});
