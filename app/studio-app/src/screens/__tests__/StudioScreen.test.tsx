import type { ReactNode } from 'react';
import { fireEvent, screen } from '@testing-library/react-native';

import { renderWithProviders } from '@/utils/test-utils';
import { STUDIO_VARIANTS, type StudioVariant } from '@/studio/variant/studioVariants';
import { StudioScreen } from '../StudioScreen';

let mockStudio: StudioVariant = STUDIO_VARIANTS.venue;
jest.mock('@studio/variant/currentStudio', () => ({ currentStudio: () => mockStudio }));

const mockVerify = jest.fn();
const mockSetQuery = jest.fn();
let mockBlocks = false;
let mockMe: object | undefined;
let mockListProps: Record<string, unknown> = {};
const mockMenu = {
  query: 'pod',
  setQuery: mockSetQuery,
  sections: [{ key: 's' }],
  results: [],
  searching: true,
  countFor: jest.fn(),
  recentShown: false,
  toggleRecent: jest.fn(),
  open: jest.fn(),
};

jest.mock('@studio/components/StudioTabScreen', () => ({
  StudioTabScreen: ({ children }: { children: ReactNode }) => children,
}));
jest.mock('@/studio/menu/useStudioAppMenu', () => ({ useStudioAppMenu: () => mockMenu }));
jest.mock('@/hooks/useMe', () => ({ useMe: () => ({ data: { me: mockMe } }) }));
jest.mock('@/hooks/useStudioEmailGate', () => ({
  useStudioEmailGate: () => ({
    blocks: (mode: string) => mode === 'VENUE' && mockBlocks,
    verifyEmail: mockVerify,
  }),
}));
jest.mock('@/components/studio-options/StudioEmailGateNotice', () => {
  const { Pressable } = jest.requireActual('react-native');
  return {
    StudioEmailGateNotice: ({ onVerify }: { onVerify: () => void }) => (
      <Pressable testID="email-notice" onPress={onVerify} />
    ),
  };
});
jest.mock('@/components/studio-options/StudioSearchField', () => {
  const { TextInput } = jest.requireActual('react-native');
  return {
    StudioSearchField: ({ value, onChange }: { value: string; onChange: (v: string) => void }) => (
      <TextInput testID="studio-search" value={value} onChangeText={onChange} />
    ),
  };
});
jest.mock('@/components/studio-options/StudioOptionsList', () => {
  const { View } = jest.requireActual('react-native');
  return {
    StudioOptionsList: (props: Record<string, unknown>) => {
      mockListProps = props;
      return <View testID="studio-list" />;
    },
  };
});

beforeEach(() => {
  jest.clearAllMocks();
  mockStudio = STUDIO_VARIANTS.venue;
  mockListProps = {};
  mockBlocks = false;
  mockMe = { _id: 'u1' };
});

it('lists every venue option with search, wired to the member Studio menu', () => {
  renderWithProviders(<StudioScreen />);
  fireEvent.changeText(screen.getByTestId('studio-search'), 'food');
  expect(mockSetQuery).toHaveBeenCalledWith('food');
  expect(mockListProps).toEqual({
    mode: 'VENUE',
    sections: mockMenu.sections,
    results: mockMenu.results,
    searching: true,
    query: 'pod',
    countFor: mockMenu.countFor,
    recentShown: false,
    onToggleRecent: mockMenu.toggleRecent,
    onOpen: mockMenu.open,
  });
  expect(screen.queryByTestId('email-notice')).toBeNull();
  expect(screen.getByTestId('studio-venue-hint')).toHaveTextContent(
    'Every venue option opens for this venue',
  );
});

it('locks the list behind email verification when the studio needs it', () => {
  mockBlocks = true;
  renderWithProviders(<StudioScreen />);
  expect(screen.queryByTestId('studio-list')).toBeNull();
  fireEvent.press(screen.getByTestId('email-notice'));
  expect(mockVerify).toHaveBeenCalled();
});

it('does not lock before the profile has loaded', () => {
  mockBlocks = true;
  mockMe = undefined;
  renderWithProviders(<StudioScreen />);
  expect(screen.getByTestId('studio-list')).toBeTruthy();
});

it.each([
  ['host', 'HOST'],
  ['club', 'CLUB'],
  ['brand', 'ECOMM'],
] as const)('lists the %s app’s own studio', (id, mode) => {
  mockStudio = STUDIO_VARIANTS[id];
  renderWithProviders(<StudioScreen />);
  expect(mockListProps).toMatchObject({ mode });
  expect(screen.queryByTestId('studio-venue-hint')).toBeNull();
});

it('lists nothing in Gig Jobs, which has no studio', () => {
  mockStudio = STUDIO_VARIANTS.gig;
  renderWithProviders(<StudioScreen />);
  expect(screen.queryByTestId('studio-search')).toBeNull();
  expect(screen.queryByTestId('studio-list')).toBeNull();
  expect(mockListProps).toEqual({});
});
