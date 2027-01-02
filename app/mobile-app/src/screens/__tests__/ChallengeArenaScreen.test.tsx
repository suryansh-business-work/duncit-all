import { screen } from '@testing-library/react-native';

import { ChallengeArenaScreen } from '@/screens/ChallengeArenaScreen';
import { renderWithProviders } from '@/utils/test-utils';

let mockLive: Record<string, unknown>;
let mockScan: { tone: string; message: string } | null;
jest.mock('@react-navigation/native', () => ({
  useRoute: () => ({ params: { challengeId: 'c1' } }),
}));
jest.mock('@/hooks/usePodChallengeLive', () => ({ usePodChallengeLive: () => mockLive }));
jest.mock('@/hooks/useCheckpointScan', () => ({ useCheckpointScan: () => mockScan }));
jest.mock('@/hooks/useTranslation', () => ({
  useTranslation: () => ({
    t: (key: string, options?: { vars?: Record<string, unknown> }) =>
      [key, ...Object.values(options?.vars ?? {})].join(' '),
  }),
}));
jest.mock('@/components/StackScreen', () => ({
  StackScreen: ({ children }: { children: unknown }) => children,
}));
jest.mock('@/components/LoadingIndicator', () => ({ LoadingIndicator: mockStub('loading') }));
jest.mock('@/components/challenge/ChallengeBallots', () => ({
  ChallengeBallots: mockStub('ballots'),
}));
jest.mock('@/components/challenge/ChallengeClock', () => ({ ChallengeClock: mockStub('clock') }));
jest.mock('@/components/challenge/ChallengeJudgeSheet', () => ({
  ChallengeJudgeSheet: mockStub('judge'),
}));
jest.mock('@/components/challenge/ChallengeResultCard', () => ({
  ChallengeResultCard: mockStub('result-card'),
}));
jest.mock('@/components/challenge/ChallengeStandings', () => ({
  ChallengeStandings: mockStub('standings'),
}));
jest.mock('@/components/challenge/tools/ChallengeToolPanels', () => ({
  ChallengeToolPanels: mockStub('panels'),
}));

function mockStub(testID: string) {
  return (props: object) =>
    jest
      .requireActual('react')
      .createElement(jest.requireActual('react-native').View, { ...props, testID });
}

const tool = (kind: string, config = '{}') => ({
  instance_id: kind,
  input_kind: kind,
  config_json: config,
});

const challenge = (over: Record<string, unknown> = {}) => ({
  id: 'c1',
  name: 'Quiz night',
  status: 'LIVE',
  current_round: 2,
  tools: [tool('ROUND', '{"rounds":3}'), tool('CLOCK'), tool('VOTE'), tool('JUDGE')],
  viewer: { can_interact: true, can_judge: true },
  standings: [],
  result: null,
  ...over,
});

const mount = (live: Record<string, unknown>) => {
  mockLive = { isLoading: false, error: '', receivedAt: 1, adopt: jest.fn(), ...live };
  renderWithProviders(<ChallengeArenaScreen />);
};

beforeEach(() => {
  mockScan = null;
});

describe('ChallengeArenaScreen', () => {
  it('waits while the challenge loads', () => {
    mount({ isLoading: true, challenge: null });
    expect(screen.getByTestId('loading')).toBeOnTheScreen();
  });

  it('says a missing challenge is not available, or why the read failed', () => {
    mount({ challenge: null });
    expect(screen.getByText('mweb.challenge.notAvailable')).toBeOnTheScreen();
    mount({ challenge: null, error: 'Not allowed' });
    expect(screen.getByText('Not allowed')).toBeOnTheScreen();
  });

  it('gives a live viewer the round, clock, ballot and judging sheet', () => {
    mount({ challenge: challenge() });
    expect(screen.getByText('mweb.challenge.roundOf 2 3')).toBeOnTheScreen();
    ['clock', 'standings', 'panels', 'ballots', 'judge'].forEach((id) =>
      expect(screen.getByTestId(id)).toBeOnTheScreen(),
    );
  });

  it('keeps ballots and judging from a spectator', () => {
    mount({ challenge: challenge({ viewer: { can_interact: false, can_judge: false } }) });
    expect(screen.queryByTestId('ballots')).toBeNull();
    expect(screen.queryByTestId('judge')).toBeNull();
  });

  it('holds the result back until the server has one', () => {
    mount({ challenge: challenge({ status: 'COMPLETED' }) });
    expect(screen.getByText('mweb.challenge.resultsPending')).toBeOnTheScreen();
    expect(screen.queryByTestId('result-card')).toBeNull();
  });

  it('announces only the winners once the result is in', () => {
    const result = {
      winner_ids: ['a'],
      standings: [
        { competitor_id: 'a', name: 'Asha' },
        { competitor_id: 'b', name: 'Bala' },
      ],
    };
    mockScan = { tone: 'success', message: 'Checkpoint reached' };
    mount({ challenge: challenge({ status: 'COMPLETED', result }) });
    expect(screen.getByText('mweb.challenge.winnerAnnouncement Asha')).toBeOnTheScreen();
    expect(screen.getByTestId('result-card')).toBeOnTheScreen();
    expect(screen.getByTestId('challenge-checkpoint-scan')).toBeOnTheScreen();
  });
});
