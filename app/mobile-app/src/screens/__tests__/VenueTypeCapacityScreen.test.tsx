import {
  act,
  fireEvent,
  screen,
  waitFor,
  waitForElementToBeRemoved,
} from '@testing-library/react-native';

import { VenueStatus } from '@/generated/graphql/graphql';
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
// The library, the crop sheet and the upload have their own suites.
const mockPick = jest.fn().mockResolvedValue(undefined);
let mockUploaded: (url: string) => void;
let mockFolder = '';
jest.mock('@/hooks/useMediaUpload', () => ({
  useMediaUpload: (folder: string, onUploaded: (url: string) => void) => {
    mockFolder = folder;
    mockUploaded = onUploaded;
    return {
      uploading: false,
      pending: null,
      pick: mockPick,
      confirm: jest.fn(),
      cancel: jest.fn(),
    };
  },
}));
jest.mock('@/hooks/useUploadSettings', () => ({ useUploadSettings: () => null }));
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

const HALL = {
  label: 'Hall',
  capacity: 40,
  kind: 'HALL',
  kind_other: '',
  photo_url: '',
  ai_enabled: false,
  table_id: null,
};
const TABLE = {
  ...HALL,
  label: 'Table number 5',
  capacity: 4,
  kind: 'TABLE',
  ai_enabled: true,
  table_id: 't5',
  photo_url: 'https://cdn/t5.jpg',
};

let setupVenue: Record<string, unknown> = {
  id: 'v1',
  status: VenueStatus.Submitted,
  venue_type: 'Cafe',
  capacity_items: [HALL],
  amenities: [],
  facilities: [],
  security: [],
};
const config = {
  venue_types: ['Cafe', 'Rooftop'],
  capacity_item_limit: 2,
  space_kinds: ['TABLE', 'HALL', 'OTHER'],
  space_kind_other_max_length: 40,
  space_label_max_length: 60,
  space_capacity_max: 5000,
  table_label_max_length: 20,
  table_seats_max: 50,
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
    capacity_items: [HALL],
  };
  handlers = new Map<unknown, Handler>([
    [VenueSetupDocument, () => ({ myVenue: setupVenue })],
    [VenueSetupConfigDocument, () => ({ venueRegistrationConfig: config })],
    [UpdateVenueSetupDocument, () => ({ updateVenueSetup: { id: 'v1' } })],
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

const saved = () => calls(UpdateVenueSetupDocument).map(([, variables]) => variables);
const pickKind = (kind: string) => {
  fireEvent.press(screen.getByTestId('space-kind-trigger'));
  fireEvent.press(screen.getByTestId(`space-kind-${kind}`));
};

describe('VenueTypeCapacityScreen — the venue type', () => {
  it('saves only the type, then re-reads the venue', async () => {
    await mount();
    expect(screen.getByTestId('venue-type-capacity-screen-title')).toHaveTextContent(
      'Type & Capacity',
    );
    expect(screen.getByTestId('venue-type-Cafe').props['aria-checked']).toBe(true);
    expect(screen.getByTestId('venue-type-save')).toBeDisabled();
    fireEvent.press(screen.getByTestId('venue-type-Rooftop'));
    fireEvent.press(screen.getByTestId('venue-type-save'));
    await waitFor(() => expect(screen.getByTestId('venue-type-saved')).toBeOnTheScreen());
    expect(saved()).toEqual([{ venue_id: 'v1', input: { venue_type: 'Rooftop' } }]);
    expect(calls(VenueSetupDocument)).toHaveLength(2);
    expect(screen.getByTestId('venue-type-save')).toBeDisabled();
  });

  it('says why the server refused a type', async () => {
    handlers.set(UpdateVenueSetupDocument, () => {
      throw new Error('Pick one of the listed venue types');
    });
    await mount();
    fireEvent.press(screen.getByTestId('venue-type-Rooftop'));
    fireEvent.press(screen.getByTestId('venue-type-save'));
    expect(await screen.findByTestId('venue-type-error')).toHaveTextContent(
      'Pick one of the listed venue types',
    );
    expect(screen.queryByTestId('venue-type-saved')).toBeNull();
  });

  it('fixes an approved venue’s type and says so, leaving its spaces editable', async () => {
    setupVenue = { ...setupVenue, status: VenueStatus.Approved };
    await mount();
    expect(screen.getByTestId('venue-type-capacity-locked')).toBeOnTheScreen();
    expect(screen.getByTestId('venue-type-locked')).toHaveTextContent('Cafe');
    expect(screen.queryByTestId('venue-type-Rooftop')).toBeNull();
    expect(screen.queryByTestId('venue-type-save')).toBeNull();
    expect(screen.getByTestId('space-0-edit')).toBeEnabled();
  });

  it('lets a venue approved without a type pick one', async () => {
    setupVenue = { ...setupVenue, status: VenueStatus.Approved, venue_type: null };
    await mount();
    expect(screen.queryByTestId('venue-type-capacity-locked')).toBeNull();
    fireEvent.press(screen.getByTestId('venue-type-Rooftop'));
    fireEvent.press(screen.getByTestId('venue-type-save'));
    await waitFor(() => expect(saved()).toHaveLength(1));
  });
});

describe('VenueTypeCapacityScreen — your spaces', () => {
  it('lists each space with what it is, and offers the AI switch on a table only', async () => {
    setupVenue = { ...setupVenue, capacity_items: [HALL, TABLE] };
    await mount();
    expect(screen.getByTestId('space-0')).toHaveTextContent(/Hall.*Hall · 40 people/);
    expect(screen.getByTestId('space-1')).toHaveTextContent(/Table number 5.*Table · 4 people/);
    expect(screen.getByTestId('venue-spaces-total')).toHaveTextContent('44 people in all');
    // The heading and its total sit on the page; only the rows are in the list card.
    const list = screen.getByTestId('venue-spaces-list');
    expect(list).toContainElement(screen.getByTestId('space-0'));
    expect(list).not.toContainElement(screen.getByTestId('venue-spaces-total'));
    expect(screen.queryByTestId('space-0-ai')).toBeNull();
    expect(screen.getByTestId('space-1-ai-switch').props.value).toBe(true);
    expect(screen.getByLabelText('AI table status for Table number 5')).toBeOnTheScreen();
    expect(screen.getByLabelText('Photo of Table number 5')).toBeOnTheScreen();
    expect(screen.getByTestId('space-add')).toBeDisabled();
    expect(screen.getByTestId('venue-spaces-limit')).toHaveTextContent(
      'You can add up to 2 spaces.',
    );
  });

  it('asks what an older space is for, and never offers to remove the only one', async () => {
    setupVenue = { ...setupVenue, capacity_items: [{ ...HALL, kind: null }] };
    await mount();
    expect(screen.getByTestId('space-0-kind-missing')).toBeOnTheScreen();
    expect(screen.queryByTestId('space-0-remove')).toBeNull();
  });

  it('says so when there are no spaces yet', async () => {
    setupVenue = { ...setupVenue, capacity_items: [] };
    await mount();
    expect(screen.getByTestId('venue-spaces-empty')).toBeOnTheScreen();
    expect(screen.queryByTestId('venue-spaces-total')).toBeNull();
  });

  it('turns a table’s AI off there and then, sending only the spaces', async () => {
    const bare = { ...TABLE, photo_url: '' };
    setupVenue = { ...setupVenue, capacity_items: [HALL, bare] };
    await mount();
    expect(screen.queryByTestId('space-photo')).toBeNull();
    fireEvent(screen.getByTestId('space-1-ai-switch'), 'valueChange', false);
    await waitFor(() => expect(saved()).toHaveLength(1));
    expect(saved()[0]).toEqual({
      venue_id: 'v1',
      input: { capacity_items: [HALL, { ...bare, ai_enabled: false }] },
    });
  });

  it('says why a switch was refused', async () => {
    setupVenue = { ...setupVenue, capacity_items: [TABLE] };
    handlers.set(UpdateVenueSetupDocument, () => {
      throw new Error('Try later');
    });
    await mount();
    fireEvent(screen.getByTestId('space-0-ai-switch'), 'valueChange', false);
    expect(await screen.findByTestId('venue-spaces-error')).toHaveTextContent('Try later');
  });

  it('adds a table: the AI switch shows the moment Table is picked, and people take numbers only', async () => {
    await mount();
    fireEvent.press(screen.getByTestId('space-add'));
    expect(screen.queryByTestId('space-ai')).toBeNull();
    pickKind('TABLE');
    expect(screen.queryByTestId('space-kind-options')).toBeNull();
    expect(screen.getByTestId('space-ai-enabled-switch').props.value).toBe(true);
    fireEvent(screen.getByTestId('space-ai-enabled-switch'), 'valueChange', false);
    fireEvent.changeText(screen.getByTestId('field-label'), ' Table number 5 ');
    fireEvent.changeText(screen.getByTestId('field-capacity'), '4 people');
    expect(screen.getByTestId('field-capacity').props.value).toBe('4');
    fireEvent.press(screen.getByTestId('space-save'));
    await waitForElementToBeRemoved(() => screen.queryByTestId('space-sheet'));
    expect(saved()[0].input).toEqual({
      capacity_items: [HALL, { ...TABLE, ai_enabled: false, table_id: null, photo_url: '' }],
    });
  });

  it('asks what Other is, and offers it no AI', async () => {
    await mount();
    fireEvent.press(screen.getByTestId('space-add'));
    pickKind('OTHER');
    expect(screen.queryByTestId('space-ai')).toBeNull();
    fireEvent.changeText(screen.getByTestId('field-label'), 'Deck');
    fireEvent.changeText(screen.getByTestId('field-capacity'), '9');
    fireEvent.press(screen.getByTestId('space-save'));
    expect(await screen.findByText('Say what this space is')).toBeOnTheScreen();
    expect(saved()).toEqual([]);
    fireEvent.changeText(screen.getByTestId('field-kind_other'), 'Pool side');
    fireEvent.press(screen.getByTestId('space-save'));
    await waitFor(() => expect(saved()).toHaveLength(1));
    expect(saved()[0].input.capacity_items[1]).toMatchObject({
      kind: 'OTHER',
      kind_other: 'Pool side',
      label: 'Deck',
    });
  });

  it('refuses an empty form and a name already used, and sends nothing', async () => {
    await mount();
    fireEvent.press(screen.getByTestId('space-add'));
    fireEvent.press(screen.getByTestId('space-save'));
    expect(await screen.findByTestId('space-kind-error')).toHaveTextContent(
      'Choose what this capacity is for',
    );
    expect(screen.getByText('Enter how many people it holds')).toBeOnTheScreen();
    fireEvent.changeText(screen.getByTestId('field-label'), 'hall');
    expect(await screen.findByText('Another space already has this name')).toBeOnTheScreen();
    expect(saved()).toEqual([]);
    fireEvent.press(screen.getByTestId('space-cancel'));
    expect(screen.queryByTestId('space-sheet')).toBeNull();
  });

  it('keeps the sheet open with the server’s reason, and forgets it on the next open', async () => {
    handlers.set(UpdateVenueSetupDocument, () => {
      throw new Error('A table named Hall exists');
    });
    await mount();
    fireEvent.press(screen.getByTestId('space-0-edit'));
    fireEvent.changeText(screen.getByTestId('field-capacity'), '50');
    fireEvent.press(screen.getByTestId('space-save'));
    expect(await screen.findByTestId('space-error')).toHaveTextContent('A table named Hall exists');
    expect(saved()[0].input.capacity_items[0].capacity).toBe(50);
    fireEvent.press(screen.getByTestId('space-cancel'));
    fireEvent.press(screen.getByTestId('space-0-edit'));
    expect(screen.queryByTestId('space-error')).toBeNull();
  });

  it('puts a photo from the phone on a space, or takes it off', async () => {
    setupVenue = { ...setupVenue, capacity_items: [TABLE] };
    await mount();
    fireEvent.press(screen.getByTestId('space-0-edit'));
    fireEvent.press(screen.getByTestId('space-photo-remove'));
    expect(screen.queryByTestId('space-photo-remove')).toBeNull();
    fireEvent.press(screen.getByTestId('space-photo-pick'));
    expect(mockPick).toHaveBeenCalledWith(1, ['images']);
    act(() => mockUploaded('https://cdn/new.jpg'));
    fireEvent.press(screen.getByTestId('space-save'));
    await waitFor(() => expect(saved()).toHaveLength(1));
    expect(saved()[0].input.capacity_items[0].photo_url).toBe('https://cdn/new.jpg');
    expect(mockFolder).toBe('/venues/spaces');
  });

  it('removes a space only after the owner confirms', async () => {
    setupVenue = { ...setupVenue, capacity_items: [HALL, TABLE] };
    await mount();
    fireEvent.press(screen.getByTestId('space-1-remove'));
    expect(screen.getByText('Remove Table number 5?')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('space-remove-cancel'));
    expect(saved()).toEqual([]);
    fireEvent.press(screen.getByTestId('space-1-remove'));
    fireEvent.press(screen.getByTestId('space-remove-confirm-btn'));
    await waitForElementToBeRemoved(() => screen.queryByTestId('space-remove-confirm'));
    expect(saved()).toEqual([{ venue_id: 'v1', input: { capacity_items: [HALL] } }]);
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
