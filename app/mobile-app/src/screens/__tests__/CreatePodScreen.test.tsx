import { act, fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import { isPodDraftId, type DraftAutosaveHandle } from '@duncit/utils';

import { CreatePodScreen } from '@/screens/CreatePodScreen';
import { useCreatePod } from '@/hooks/useCreatePod';
import { renderWithProviders } from '@/utils/test-utils';

const DRAFT_ID = 'aaaaaaaaaaaaaaaaaaaaaaaa';
const mockNavigate = jest.fn();
const mockReplace = jest.fn();
const mockSetParams = jest.fn();
const mockDispatch = jest.fn();
const mockNavigation = {
  canGoBack: () => true,
  navigate: mockNavigate,
  replace: mockReplace,
  goBack: jest.fn(),
  setParams: mockSetParams,
  dispatch: mockDispatch,
};
const mockRoute: { params: Record<string, string | undefined> | undefined } = {
  params: { draftId: DRAFT_ID },
};
/** What the leave guard last asked react-navigation for. */
const mockPrevent: {
  on: boolean;
  callback: (options: { data: { action: { type: string } } }) => void;
} = { on: false, callback: () => undefined };
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => mockNavigation,
  useRoute: () => mockRoute,
  usePreventRemove: (
    on: boolean,
    callback: (options: { data: { action: { type: string } } }) => void,
  ) => {
    mockPrevent.on = on;
    mockPrevent.callback = callback;
  },
}));
jest.mock('expo-crypto', () => ({ randomUUID: () => '0123abcd-ef45-4678-9abc-def012345678' }));
jest.mock('@/hooks/useCreatePod', () => ({ useCreatePod: jest.fn() }));
// The offer banner reads the server on its own; its suite covers what it shows.
jest.mock('@/components/commission-offer/CommissionOfferBanner', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { View: V } = require('react-native');
  return {
    CommissionOfferBanner: ({ kind }: { kind: string }) => <V testID={`offer-banner-${kind}`} />,
  };
});
// Whether the pod's category requires a challenge is a server answer; each
// test says which one it is exercising.
const mockChallengeRequired = jest.fn().mockResolvedValue(false);
jest.mock('@/services/challenge-setup', () => ({
  challengeRequired: (podId: string) => mockChallengeRequired(podId),
}));
const mockFetch = jest.fn().mockResolvedValue(undefined);
jest.mock('@/stores/home.store', () => ({
  useHomeStore: { getState: () => ({ fetch: mockFetch }) },
}));
// The Start screen gate has its own suite: here it records what it was told and
// opens the stepper with the category a test sets.
const mockGate: {
  fresh?: boolean;
  currency?: string;
  header?: React.ReactNode;
  category: string | null;
} = {
  category: null,
};
jest.mock('@/components/create-pod/start/CreatePodStartGate', () => ({
  CreatePodStartGate: (p: {
    fresh: boolean;
    currencySymbol: string;
    header?: React.ReactNode;
    children: (category: string | null) => React.ReactNode;
  }) => {
    mockGate.header = p.header;
    mockGate.fresh = p.fresh;
    mockGate.currency = p.currencySymbol;
    return p.children(mockGate.category);
  },
}));
// The stepper is covered in its own spec; stub it to drive the screen's publish flow.
jest.mock('@/components/create-pod', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { Pressable, Text } = require('react-native');
  return {
    CreatePodStepper: ({
      onPublish,
      onAutosave,
      header,
      initialValues,
    }: {
      onPublish: (id: string, input: unknown) => Promise<void>;
      onAutosave: (handle: DraftAutosaveHandle) => void;
      header?: unknown;
      initialValues: Record<string, unknown>;
    }) => {
      mockStepper.onAutosave = onAutosave;
      mockStepper.initialValues = initialValues;
      return (
        <>
          {header}
          <Pressable testID="mock-publish" onPress={() => void onPublish('draft-1', {})}>
            <Text>publish</Text>
          </Pressable>
        </>
      );
    },
  };
});
const mockStepper: {
  onAutosave: (handle: DraftAutosaveHandle) => void;
  initialValues?: Record<string, unknown>;
} = {
  onAutosave: () => undefined,
};
const report = (handle: DraftAutosaveHandle) =>
  act(() => {
    mockStepper.onAutosave(handle);
  });
const BACK = { type: 'GO_BACK' };

const mockedUse = useCreatePod as jest.Mock;

const api = (over: Record<string, unknown> = {}) => ({
  isHost: true,
  clubs: [],
  venues: [],
  products: [],
  isLoading: false,
  initialValues: {},
  initialStep: 0,
  initialDraftId: 'd1',
  finance: { currency_symbol: '₹' },
  fresh: false,
  saveDraft: jest.fn().mockResolvedValue('d1'),
  moderate: jest.fn().mockResolvedValue({ allowed: true, violations: [] }),
  publish: jest.fn().mockResolvedValue({ id: 'pod-1', venue_approval_status: 'NONE' }),
  ...over,
});

beforeEach(() => {
  jest.clearAllMocks();
  mockRoute.params = { draftId: DRAFT_ID };
  mockGate.fresh = undefined;
  mockGate.category = null;
  mockStepper.initialValues = undefined;
});

describe('CreatePodScreen', () => {
  it('shows the loading spinner while options load', () => {
    mockedUse.mockReturnValue(api({ isLoading: true }));
    renderWithProviders(<CreatePodScreen />);
    expect(screen.getByTestId('create-pod-loading')).toBeOnTheScreen();
  });

  it('gates non-hosts with a become-a-host CTA', () => {
    mockedUse.mockReturnValue(api({ isHost: false }));
    renderWithProviders(<CreatePodScreen />);
    expect(screen.getByTestId('create-pod-not-host')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('create-pod-become-host'));
    expect(mockNavigate).toHaveBeenCalledWith('BecomeHost');
  });

  it('hands the stepper the commission banner to scroll above the steps', () => {
    mockedUse.mockReturnValue(api());
    renderWithProviders(<CreatePodScreen />);
    expect(screen.getByTestId('offer-banner-HOST')).toBeOnTheScreen();
  });

  it('gives the Start screen the same commission banner', () => {
    mockedUse.mockReturnValue(api({ fresh: true }));
    renderWithProviders(<CreatePodScreen />);
    const banner = mockGate.header as React.ReactElement<{ kind: string }>;
    expect(banner.props.kind).toBe('HOST');
  });

  it('opens a fresh pod on the Start screen with the pod currency, and a draft straight on the stepper', () => {
    mockedUse.mockReturnValue(api({ fresh: true }));
    const { unmount } = renderWithProviders(<CreatePodScreen />);
    expect(mockGate).toMatchObject({ fresh: true, currency: '₹' });
    unmount();
    mockedUse.mockReturnValue(api({ fresh: false }));
    renderWithProviders(<CreatePodScreen />);
    expect(mockGate.fresh).toBe(false);
  });

  it('hands the stepper the category picked on the Start screen, over the fresh form', () => {
    mockGate.category = 's1|u1';
    mockedUse.mockReturnValue(api({ fresh: true, initialValues: { location_id: 'loc-1' } }));
    renderWithProviders(<CreatePodScreen />);
    expect(mockStepper.initialValues).toEqual({ location_id: 'loc-1', host_category_key: 's1|u1' });
  });

  describe('Host Again', () => {
    const copied = { source_title: 'Sunday Pottery Jam', notices: [] };
    const locations = [
      { id: 'loc-1', location_name: 'Lucknow', city: 'Lucknow' },
      { id: 'loc-2', location_name: 'Kanpur Central', city: '' },
    ];

    it('names the copied pod above the steps, and no city while the copy keeps the header city', () => {
      mockedUse.mockReturnValue(
        api({
          hostAgain: copied,
          locations,
          selectedLocationId: 'loc-1',
          initialValues: { location_id: 'loc-1' },
        }),
      );
      renderWithProviders(<CreatePodScreen />);
      expect(screen.getByTestId('create-pod-host-again-source')).toHaveTextContent(
        /Sunday Pottery Jam/,
      );
      expect(screen.queryByTestId('create-pod-host-again-city')).toBeNull();
    });

    it('names the copy’s own city when it is not the header city', () => {
      mockedUse.mockReturnValue(
        api({
          hostAgain: copied,
          locations,
          selectedLocationId: 'loc-1',
          initialValues: { location_id: 'loc-2' },
        }),
      );
      renderWithProviders(<CreatePodScreen />);
      expect(screen.getByTestId('create-pod-host-again-city')).toHaveTextContent(/Kanpur Central/);
    });

    it('names no city when the copy’s city is not one the host can pick', () => {
      mockedUse.mockReturnValue(
        api({
          hostAgain: copied,
          locations,
          selectedLocationId: 'loc-1',
          initialValues: { location_id: 'loc-9' },
        }),
      );
      renderWithProviders(<CreatePodScreen />);
      expect(screen.getByTestId('create-pod-host-again')).toBeOnTheScreen();
      expect(screen.queryByTestId('create-pod-host-again-city')).toBeNull();
    });

    it('says the copy failed and opens neither the Start screen nor the steps', () => {
      mockedUse.mockReturnValue(api({ hostAgain: 'failed', fresh: true }));
      renderWithProviders(<CreatePodScreen />);
      expect(screen.getByTestId('create-pod-host-again-failed')).toBeOnTheScreen();
      expect(mockGate.fresh).toBeUndefined();
      expect(screen.queryByTestId('mock-publish')).toBeNull();
    });
  });

  it('offers no header city switch — the pod sets its own city in step 1', () => {
    mockedUse.mockReturnValue(api());
    renderWithProviders(<CreatePodScreen />);
    expect(screen.getByTestId('create-pod-screen-title')).toBeOnTheScreen();
    expect(screen.queryByTestId('app-header')).toBeNull();
    expect(screen.queryByTestId('header-location')).toBeNull();
  });

  it('publishes, refreshes the feed and lands on Hosts Management', async () => {
    const screenApi = api();
    mockedUse.mockReturnValue(screenApi);
    renderWithProviders(<CreatePodScreen />);
    fireEvent.press(screen.getByTestId('mock-publish'));
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('HostManage'));
    expect(screenApi.publish).toHaveBeenCalledWith('draft-1', {});
    expect(mockFetch).toHaveBeenCalledWith(true);
  });

  it('lands on the pod’s Challenges screen when its category requires a challenge', async () => {
    mockChallengeRequired.mockResolvedValueOnce(true);
    const screenApi = api({
      publish: jest.fn().mockResolvedValue({ id: 'pod-9', venue_approval_status: 'NONE' }),
    });
    mockedUse.mockReturnValue(screenApi);
    renderWithProviders(<CreatePodScreen />);
    fireEvent.press(screen.getByTestId('mock-publish'));
    await waitFor(() =>
      expect(mockReplace).toHaveBeenCalledWith('HostPodChallenges', { podId: 'pod-9' }),
    );
    expect(mockChallengeRequired).toHaveBeenCalledWith('pod-9');
    expect(mockReplace).not.toHaveBeenCalledWith('HostManage');
  });

  it('lands on the waiting screen when the venue slot request is PENDING', async () => {
    const screenApi = api({
      publish: jest.fn().mockResolvedValue({ id: 'pod-2', venue_approval_status: 'PENDING' }),
    });
    mockedUse.mockReturnValue(screenApi);
    renderWithProviders(<CreatePodScreen />);
    fireEvent.press(screen.getByTestId('mock-publish'));
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('PodPending', { podId: 'pod-2' }));
    expect(mockFetch).toHaveBeenCalledWith(true);
  });

  describe('draft id', () => {
    it('resumes the draft named in the route, leaving the params as they are', () => {
      mockedUse.mockReturnValue(api());
      renderWithProviders(<CreatePodScreen />);
      expect(mockedUse).toHaveBeenCalledWith(DRAFT_ID, undefined, undefined, undefined);
      expect(mockSetParams).not.toHaveBeenCalled();
    });

    it('mints an id for a new pod and writes it into the route at once, keeping its prefill params', () => {
      mockRoute.params = { hostAgainPodId: 'pod-7' };
      mockedUse.mockReturnValue(api());
      renderWithProviders(<CreatePodScreen />);
      const minted = mockedUse.mock.calls[0]?.[0];
      expect(isPodDraftId(minted)).toBe(true);
      expect(minted.slice(8)).toBe('0123abcdef45678a');
      expect(mockedUse).toHaveBeenCalledWith(minted, undefined, 'pod-7', undefined);
      expect(mockSetParams).toHaveBeenCalledWith({ draftId: minted });
    });

    it('prefills from a Pod Request named the way the Partner app’s mWeb link names it', () => {
      mockRoute.params = { draftId: DRAFT_ID, partner_request_id: 'req-9' };
      mockedUse.mockReturnValue(api());
      renderWithProviders(<CreatePodScreen />);
      expect(mockedUse).toHaveBeenCalledWith(DRAFT_ID, 'req-9', undefined, undefined);
    });

    it('replaces a route id that is not a draft id', () => {
      mockRoute.params = { draftId: 'd1' };
      mockedUse.mockReturnValue(api());
      renderWithProviders(<CreatePodScreen />);
      expect(isPodDraftId(mockedUse.mock.calls[0]?.[0])).toBe(true);
      expect(mockSetParams).toHaveBeenCalled();
    });
  });

  it('opens no form when the draft cannot be read, and retries on request', () => {
    const retry = jest.fn();
    mockedUse.mockReturnValue(api({ loadFailed: true, isHost: false, retry }));
    renderWithProviders(<CreatePodScreen />);
    expect(screen.getByTestId('create-pod-load-failed')).toHaveTextContent(
      'Could not open this draft. Check your connection and try again.',
    );
    expect(screen.queryByTestId('mock-publish')).toBeNull();
    // Not mistaken for a host without access.
    expect(screen.queryByTestId('create-pod-not-host')).toBeNull();
    fireEvent.press(screen.getByTestId('create-pod-load-retry'));
    expect(retry).toHaveBeenCalledTimes(1);
  });

  it('shows the save state the stepper reports in the header corner', () => {
    mockedUse.mockReturnValue(api());
    renderWithProviders(<CreatePodScreen />);
    expect(screen.queryByTestId('draft-save-indicator')).toBeNull();
    const flush = jest.fn().mockResolvedValue(true);
    report({ status: 'saving', unsaved: true, flush });
    expect(
      within(screen.getByTestId('draft-save-indicator')).getByText('Saving…'),
    ).toBeOnTheScreen();
    report({ status: 'saved', unsaved: false, flush });
    expect(within(screen.getByTestId('draft-save-indicator')).getByText('Saved')).toBeOnTheScreen();
    report({ status: 'error', unsaved: true, flush });
    expect(
      within(screen.getByTestId('draft-save-indicator')).getByText('Not saved — retrying'),
    ).toBeOnTheScreen();
  });

  describe('leaving', () => {
    it('only holds the way out while something is unsaved', () => {
      mockedUse.mockReturnValue(api());
      renderWithProviders(<CreatePodScreen />);
      expect(mockPrevent.on).toBe(false);
      report({ status: 'saved', unsaved: true, flush: jest.fn() });
      expect(mockPrevent.on).toBe(true);
      report({ status: 'saved', unsaved: false, flush: jest.fn() });
      expect(mockPrevent.on).toBe(false);
    });

    it('saves first, then leaves', async () => {
      mockedUse.mockReturnValue(api());
      renderWithProviders(<CreatePodScreen />);
      const flush = jest.fn().mockResolvedValue(true);
      report({ status: 'saved', unsaved: true, flush });
      act(() => mockPrevent.callback({ data: { action: BACK } }));
      await waitFor(() => expect(mockDispatch).toHaveBeenCalledWith(BACK));
      expect(flush).toHaveBeenCalledTimes(1);
      expect(screen.queryByText('Leave without saving?')).toBeNull();
    });

    it('asks when the save fails: Stay keeps the host here, Leave anyway goes', async () => {
      mockedUse.mockReturnValue(api());
      renderWithProviders(<CreatePodScreen />);
      report({ status: 'error', unsaved: true, flush: jest.fn().mockResolvedValue(false) });
      act(() => mockPrevent.callback({ data: { action: BACK } }));
      expect(await screen.findByText('Leave without saving?')).toBeOnTheScreen();
      fireEvent.press(screen.getByTestId('create-pod-leave-cancel'));
      await waitFor(() => expect(screen.queryByText('Leave without saving?')).toBeNull());
      expect(mockDispatch).not.toHaveBeenCalled();

      act(() => mockPrevent.callback({ data: { action: BACK } }));
      fireEvent.press(await screen.findByTestId('create-pod-leave-confirm'));
      expect(mockDispatch).toHaveBeenCalledWith(BACK);
    });
  });
});
