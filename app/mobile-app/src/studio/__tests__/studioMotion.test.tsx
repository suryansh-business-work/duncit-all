import { Animated } from 'react-native';
import { screen } from '@testing-library/react-native';
import { motion } from '@duncit/auth-tokens';
import { STUDIO_OPTION_LIST, type StudioOptionItem } from '@duncit/utils';

import { useReduceMotion } from '@/hooks/useReduceMotion';
import { renderWithProviders } from '@/utils/test-utils';

import { AttentionCard } from '../dashboard/AttentionCard';
import { DetailsRow } from '../dashboard/DetailsRow';
import { HighlightsSection } from '../dashboard/highlights/HighlightsSection';
import { QuickActions } from '../dashboard/QuickActions';
import { AccountTab, ACCOUNT_ROWS } from '../screens/AccountTab';
import { MoreTab } from '../screens/MoreTab';

jest.mock('@/hooks/useReduceMotion', () => ({ useReduceMotion: jest.fn(() => false) }));
jest.mock('@/hooks/useFeatureFlag', () => ({ usePublicFeatureFlags: () => [] }));
jest.mock('@/hooks/useMe', () => ({ useMe: () => ({ data: { me: { full_name: 'Asha Rao' } } }) }));
jest.mock('@/hooks/useLogout', () => ({ useLogout: () => jest.fn() }));
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ navigate: jest.fn() }),
}));

const reduce = jest.mocked(useReduceMotion);
const pods = STUDIO_OPTION_LIST.VENUE.find((o) => o.key === 'pods') as StudioOptionItem;

/** The places the entries took, in the order they started rising. */
const places = (ui: React.ReactElement) => {
  const timing = jest.spyOn(Animated, 'timing');
  renderWithProviders(ui);
  return timing.mock.calls
    .map(([, config]) => config)
    .filter((config) => config.duration === motion.base && config.useNativeDriver)
    .map((config) => (config.delay ?? 0) / motion.stagger);
};

beforeEach(() => reduce.mockReturnValue(false));
afterEach(() => jest.restoreAllMocks());

describe('the studio dashboard’s sections', () => {
  it.each([
    [
      'what is waiting',
      <AttentionCard key="a" waiting={[{ item: pods, count: 1 }]} onOpen={jest.fn()} />,
      1,
    ],
    ['the key numbers', <HighlightsSection key="h">{null}</HighlightsSection>, 4],
    ['the quick actions', <QuickActions key="q" actions={[pods]} onOpen={jest.fn()} />, 5],
    ['the detailed dashboard', <DetailsRow key="d" onPress={jest.fn()} />, 5],
  ])('rises %s in its turn', (_name, ui, place) => {
    expect(places(ui)).toContain(place);
  });

  it('holds still for a reader who asked for less motion', () => {
    reduce.mockReturnValue(true);
    expect(places(<QuickActions actions={[pods]} onOpen={jest.fn()} />)).toEqual([]);
    expect(screen.getByTestId('quick-action-pods')).toBeTruthy();
  });
});

describe('the studio’s row lists', () => {
  it('rises the account rows one after another', () => {
    expect(places(<AccountTab />)).toEqual(ACCOUNT_ROWS.map((_row, index) => index));
  });

  it('rises the More rows one after another', () => {
    const turns = places(<MoreTab onTab={jest.fn()} />);
    expect(turns.length).toBeGreaterThan(1);
    expect(turns).toEqual(turns.map((_turn, index) => index));
  });
});
