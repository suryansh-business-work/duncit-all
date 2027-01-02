import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';

import { SaveFreelancerProfileDocument } from '@/graphql/gigs';
import { FreelancerProfileScreen } from '@/screens/FreelancerProfileScreen';
import { graphqlRequest } from '@/services/graphql.client';
import { renderWithProviders } from '@/utils/test-utils';

const mockReplace = jest.fn();
const mockNavigate = jest.fn();
const mockRefetchMe = jest.fn(async () => undefined);
let mockContextFailed: boolean;
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ replace: mockReplace, navigate: mockNavigate }),
}));
jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));
jest.mock('@/stores/me.store', () => ({
  useMeStore: (select: (state: object) => unknown) => select({ refetch: mockRefetchMe }),
}));
jest.mock('@/hooks/useTranslation', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
jest.mock('@/components/gigs/useGigContext', () => ({
  useGigContext: () => ({
    categories: [],
    viewer: null,
    failed: mockContextFailed,
    loading: false,
  }),
}));
jest.mock('@/components/StackScreen', () => ({
  StackScreen: ({ children }: { children: unknown }) => children,
}));
jest.mock('@/components/gigs/FreelancerFormFields', () => ({
  FreelancerFormFields: () => null,
}));
jest.mock('@/components/gigs/GigNote', () => ({
  ContactSharingNotice: () => null,
  GigNote: ({ testID }: { testID: string }) =>
    jest.requireActual('react').createElement(jest.requireActual('react-native').View, { testID }),
}));

const mockRequest = graphqlRequest as jest.Mock;

const saved = {
  id: 'f1',
  display_name: 'Asha Rao',
  category_ids: ['cat1'],
  skills: ['Photography'],
  location_id: 'loc1',
  locality: '',
  city: 'Lucknow',
  bio: '',
  portfolio_url: '',
  experience_years: 2,
  contact_phone: '+919876543210',
  contact_email: '',
  is_available: true,
};

const answer = (profile: typeof saved | null, save: () => Promise<unknown>) =>
  mockRequest.mockImplementation((document) =>
    document === SaveFreelancerProfileDocument
      ? save()
      : Promise.resolve({ myFreelancerProfile: profile }),
  );

const saveCalls = () =>
  mockRequest.mock.calls.filter(([document]) => document === SaveFreelancerProfileDocument);

beforeEach(() => {
  mockRequest.mockReset();
  mockReplace.mockReset();
  mockNavigate.mockReset();
  mockRefetchMe.mockClear();
  mockContextFailed = false;
});

describe('FreelancerProfileScreen', () => {
  it('saves a returning freelancer and goes to the gig board', async () => {
    answer(saved, async () => ({}));
    renderWithProviders(<FreelancerProfileScreen />);
    fireEvent.press(await screen.findByTestId('freelancer-submit'));
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('GigJobs'));
    expect(mockRefetchMe).toHaveBeenCalled();
    expect(saveCalls()).toHaveLength(1);

    fireEvent.press(screen.getByTestId('freelancer-browse'));
    expect(mockNavigate).toHaveBeenCalledWith('GigJobs');
  });

  it('shows why a save failed and stays on the form', async () => {
    answer(saved, () => Promise.reject(new Error('Server said no')));
    renderWithProviders(<FreelancerProfileScreen />);
    fireEvent.press(await screen.findByTestId('freelancer-submit'));
    expect(await screen.findByRole('alert')).toBeOnTheScreen();
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it('does not save a new freelancer whose required fields are empty', async () => {
    answer(null, async () => ({}));
    renderWithProviders(<FreelancerProfileScreen />);
    fireEvent.press(await screen.findByTestId('freelancer-submit'));
    // Let the schema check settle before asserting nothing was sent.
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
    expect(screen.queryByTestId('freelancer-browse')).toBeNull();
    expect(saveCalls()).toHaveLength(0);
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it('says the profile could not load', async () => {
    mockRequest.mockRejectedValue(new Error('offline'));
    renderWithProviders(<FreelancerProfileScreen />);
    expect(await screen.findByTestId('freelancer-failed')).toBeOnTheScreen();
    expect(screen.queryByTestId('freelancer-submit')).toBeNull();
  });

  it('says so when the gig context could not load', async () => {
    mockContextFailed = true;
    answer(saved, async () => ({}));
    renderWithProviders(<FreelancerProfileScreen />);
    expect(await screen.findByTestId('freelancer-failed')).toBeOnTheScreen();
  });
});
