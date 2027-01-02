import { Animated } from 'react-native';
import { screen } from '@testing-library/react-native';
import { motion } from '@duncit/auth-tokens';
import { STUDIO_SHARED_SECTIONS } from '@duncit/utils';

import { useReduceMotion } from '@/hooks/useReduceMotion';
import { renderWithProviders } from '@/utils/test-utils';
import { STUDIO_VARIANTS } from '@/studio/variant/studioVariants';
import { GigDashboardBody } from '@studio/dashboard/GigDashboardBody';

import { AccessMessage } from '../AccessMessage';
import { ApplySteps } from '../ApplySteps';

jest.mock('@/hooks/useReduceMotion', () => ({ useReduceMotion: jest.fn(() => false) }));
jest.mock('@/screens/IntroScreen/useIntroSlides', () => ({
  useIntroSlides: () => [{ uri: 'https://example.test/one.jpg' }],
}));
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ dispatch: jest.fn() }),
}));
const mockGigRows = STUDIO_SHARED_SECTIONS.filter((section) => section.key === 'gigs').flatMap(
  (section) => section.items,
);
jest.mock('@studio/navigation/linking', () => ({ linkOptionsOf: () => mockGigRows }));

const reduce = jest.mocked(useReduceMotion);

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

it('rises the three apply steps one after another', () => {
  expect(places(<ApplySteps />)).toEqual([0, 1, 2]);
});

it('rises the Gig Jobs ways in one after another', () => {
  const turns = places(<GigDashboardBody studio={STUDIO_VARIANTS.gig} />);
  expect(turns.length).toBeGreaterThan(1);
  expect(turns).toEqual(turns.map((_turn, index) => index));
});

it('brings a gate message in once, as one piece', () => {
  expect(places(<AccessMessage testID="gate" icon="cloud-off" title="Offline" />)).toEqual([0]);
});

it('shows everything at once to a reader who asked for less motion', () => {
  reduce.mockReturnValue(true);
  expect(places(<ApplySteps />)).toEqual([]);
  expect(screen.getByTestId('studio-apply-steps')).toBeTruthy();
});
