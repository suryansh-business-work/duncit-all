import { motion } from '@duncit/auth-tokens';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { Animated } from 'react-native';

import { SurveyScreen } from '@/screens/SurveyScreen';
import { useSurveyData } from '@/hooks/useSurvey';
import { useSignupWelcomeStore } from '@/stores/signup-welcome.store';
import { renderWithProviders } from '@/utils/test-utils';

jest.mock('@/components/AppHeader', () => ({ AppHeader: () => null }));
jest.mock('@/hooks/useSurvey', () => ({
  ...jest.requireActual('@/hooks/useSurvey'),
  useSurveyData: jest.fn(),
}));

const mockSave = jest.fn();
let mockSaving = false;
jest.mock('@/stores/survey.store', () => ({
  useSurveyStore: (selector: (s: { save: jest.Mock; saving: boolean }) => unknown) =>
    selector({ save: mockSave, saving: mockSaving }),
}));

const mockComplete = jest.fn();
jest.mock('@/stores/auth.store', () => ({
  useAuthStore: (selector: (s: { completeSurvey: jest.Mock }) => unknown) =>
    selector({ completeSurvey: mockComplete }),
}));

const mockedData = jest.mocked(useSurveyData);

const TREE = [
  { id: 's1', name: 'For You', icon: null, parent_id: null, is_active: true },
  { id: 'c1', name: 'Art', icon: '🎨', parent_id: 's1', is_active: true },
  { id: 'c2', name: 'Music', icon: null, parent_id: 's1', is_active: true },
  { id: 'c3', name: 'Dance', icon: null, parent_id: 's1', is_active: true },
];

function setData(over: Record<string, unknown> = {}) {
  mockedData.mockReturnValue({
    data: { me: { interest_category_ids: [] }, categoryTree: TREE },
    isLoading: false,
    error: null,
    ...over,
  } as never);
}

beforeEach(() => {
  jest.clearAllMocks();
  mockSaving = false;
  mockSave.mockResolvedValue(undefined);
  setData();
  useSignupWelcomeStore.getState().clear();
});

/** How many whole bodies have risen in (PageRise) since the spy was set or cleared. */
const rises = (timing: jest.SpyInstance) =>
  timing.mock.calls.filter(([, config]) => config.duration === motion.base && config.delay === 0)
    .length;

describe('SurveyScreen', () => {
  it('raises the body in once; picking an interest never replays it', () => {
    const timing = jest.spyOn(Animated, 'timing');
    renderWithProviders(<SurveyScreen />);
    expect(rises(timing)).toBe(1);
    timing.mockClear();
    fireEvent.press(screen.getByTestId('chip-c1'));
    expect(rises(timing)).toBe(0);
    timing.mockRestore();
  });

  it('renders the heading and chips', () => {
    renderWithProviders(<SurveyScreen />);
    expect(screen.getByText("What's your vibe? ✨")).toBeOnTheScreen();
    expect(screen.getByTestId('chip-c1')).toBeOnTheScreen();
  });

  it('saves and completes the survey after 3 picks', async () => {
    renderWithProviders(<SurveyScreen />);
    fireEvent.press(screen.getByTestId('chip-c1'));
    fireEvent.press(screen.getByTestId('chip-c2'));
    fireEvent.press(screen.getByTestId('chip-c3'));
    fireEvent.press(screen.getByTestId('survey-submit'));
    await waitFor(() => expect(mockSave).toHaveBeenCalledWith(['c1', 'c2', 'c3']));
    expect(mockComplete).toHaveBeenCalled();
  });

  it('can be left for later with nothing picked and nothing saved', () => {
    renderWithProviders(<SurveyScreen />);
    fireEvent.press(screen.getByTestId('survey-skip'));
    expect(mockComplete).toHaveBeenCalledTimes(1);
    expect(mockSave).not.toHaveBeenCalled();
  });

  it('toggles a chip off when tapped twice', () => {
    renderWithProviders(<SurveyScreen />);
    fireEvent.press(screen.getByTestId('chip-c1')); // select
    fireEvent.press(screen.getByTestId('chip-c1')); // deselect (delete branch)
    expect(screen.getByTestId('chip-c1')).toBeOnTheScreen();
  });

  it('shows a loader while loading and a fetch error', () => {
    setData({ data: undefined, isLoading: true });
    const { rerender } = renderWithProviders(<SurveyScreen />);
    expect(screen.getByTestId('survey-loading')).toBeOnTheScreen();
    setData({ data: undefined, isLoading: false, error: new Error('boom') });
    rerender(<SurveyScreen />);
    expect(screen.getByTestId('survey-error')).toHaveTextContent('boom');
  });

  it('greets a new account while it loads, and forgets the greeting on leaving', () => {
    useSignupWelcomeStore.getState().joined('new@duncit.com');
    setData({ data: undefined, isLoading: true });
    const view = renderWithProviders(<SurveyScreen />);
    expect(screen.getByTestId('setting-up')).toBeOnTheScreen();
    expect(screen.queryByTestId('survey-loading')).toBeNull();
    expect(screen.getByTestId('verify-email-notice')).toBeOnTheScreen();
    view.unmount();
    expect(useSignupWelcomeStore.getState()).toMatchObject({
      justJoined: false,
      verifyEmail: null,
    });
  });

  it('surfaces a save error', async () => {
    const { ApiError } = jest.requireActual('@/utils/errors');
    mockSave.mockRejectedValue(new ApiError('Server is down'));
    renderWithProviders(<SurveyScreen />);
    fireEvent.press(screen.getByTestId('chip-c1'));
    fireEvent.press(screen.getByTestId('chip-c2'));
    fireEvent.press(screen.getByTestId('chip-c3'));
    fireEvent.press(screen.getByTestId('survey-submit'));
    await waitFor(() =>
      expect(screen.getByTestId('survey-op-error')).toHaveTextContent('Server is down'),
    );
    expect(mockComplete).not.toHaveBeenCalled();
  });
});
