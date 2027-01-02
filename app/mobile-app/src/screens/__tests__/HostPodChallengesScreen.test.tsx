import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import { CreatePodChallengeDocument, PodChallengeSetupDocument } from '@/graphql/challenges';
import { HostPodChallengesScreen } from '@/screens/HostPodChallengesScreen';
import { graphqlRequest } from '@/services/graphql.client';
import { renderWithProviders } from '@/utils/test-utils';

const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({
  useRoute: () => ({ params: { podId: 'pod-1' } }),
  useNavigation: () => ({ navigate: mockNavigate }),
}));
jest.mock('@/components/StackScreen', () => ({
  StackScreen: ({ children }: { children: React.ReactNode }) => children,
}));
jest.mock('@/hooks/useTranslation', () => {
  const t = (key: string) => key;
  return { useTranslation: () => ({ t }) };
});
jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));

const mockList = { challenges: [] as { id: string }[], isLoading: false, refetch: jest.fn() };
jest.mock('@/hooks/usePodChallenges', () => ({ usePodChallenges: () => mockList }));

jest.mock('@/components/challenge/host/HostChallengeCard', () => {
  const { Text } = jest.requireActual('react-native');
  return {
    HostChallengeCard: ({
      challengeId,
      onOpenArena,
    }: {
      challengeId: string;
      onOpenArena: (podId: string, id: string) => void;
    }) => (
      <Text testID={`card-${challengeId}`} onPress={() => onOpenArena('pod-1', challengeId)}>
        {challengeId}
      </Text>
    ),
  };
});

const request = graphqlRequest as jest.Mock;
const setup = (over: object = {}) => ({
  enabled: true,
  require_challenge: true,
  default_template_id: 't1',
  templates: [{ id: 't1', name: 'Quiz night' }],
  ...over,
});

let create: jest.Mock;
const mount = (config: object = setup()) => {
  request.mockImplementation((doc: unknown, vars: unknown) => {
    if (doc === PodChallengeSetupDocument) {
      return Promise.resolve({ podChallengeSetup: config });
    }
    if (doc === CreatePodChallengeDocument) return create(vars);
    return Promise.resolve({});
  });
  renderWithProviders(<HostPodChallengesScreen />);
};

beforeEach(() => {
  jest.clearAllMocks();
  mockList.challenges = [];
  create = jest.fn().mockResolvedValue({});
});

describe('HostPodChallengesScreen', () => {
  it('warns that a challenge is required above the add card', async () => {
    mount();

    expect(await screen.findByText('mweb.challenge.required')).toBeOnTheScreen();
    expect(screen.getByText('mweb.challenge.newChallenge')).toBeOnTheScreen();
    expect(screen.getByText('mweb.challenge.noChallengesYet')).toBeOnTheScreen();
  });

  it('creates a challenge from the chosen template', async () => {
    mount();

    fireEvent.press(await screen.findByText('Quiz night'));
    fireEvent.press(screen.getByTestId('host-challenge-add'));

    await waitFor(() =>
      expect(create).toHaveBeenCalledWith({
        input: { pod_id: 'pod-1', template_id: 't1', name: null },
      }),
    );
    await waitFor(() => expect(mockList.refetch).toHaveBeenCalled());
  });

  it('says why a challenge could not be created', async () => {
    create.mockRejectedValue(new Error('No slots left'));
    mount();

    fireEvent.press(await screen.findByText('Quiz night'));
    fireEvent.press(screen.getByTestId('host-challenge-add'));

    expect(await screen.findByText('No slots left')).toBeOnTheScreen();
  });

  it('drops the warning once the pod has a challenge, and opens it live', async () => {
    mockList.challenges = [{ id: 'c1' }];
    mount();

    fireEvent.press(await screen.findByTestId('card-c1'));

    expect(mockNavigate).toHaveBeenCalledWith('ChallengeArena', {
      podId: 'pod-1',
      challengeId: 'c1',
    });
    expect(screen.queryByText('mweb.challenge.required')).not.toBeOnTheScreen();
  });

  it.each([
    [setup({ enabled: false }), 'mweb.challenge.notEnabled'],
    [setup({ templates: [] }), 'mweb.challenge.noTemplates'],
  ])('explains why nothing can be added', async (config, message) => {
    mount(config);

    expect(await screen.findByText(message)).toBeOnTheScreen();
    expect(screen.queryByTestId('host-challenge-add')).not.toBeOnTheScreen();
  });

  it('reports a setup that could not load', async () => {
    request.mockRejectedValue(new Error('Offline'));
    renderWithProviders(<HostPodChallengesScreen />);

    expect(await screen.findByText('Offline')).toBeOnTheScreen();
  });
});
