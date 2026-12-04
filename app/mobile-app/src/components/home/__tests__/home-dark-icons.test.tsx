import { renderHook, screen, waitFor } from '@testing-library/react-native';

import { HomeVibeChips } from '@/components/home/HomeVibeChips';
import { useCategoryDarkIcons } from '@/hooks/useCategoryDarkIcons';
import type { VibeCategory } from '@/hooks/useHomeFeed';
import { graphqlRequest } from '@/services/graphql.client';
import { useCategoryDarkIconsStore } from '@/stores/category-dark-icons.store';
import { renderWithProviders } from '@/utils/test-utils';

jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));
const mockRequest = jest.mocked(graphqlRequest);

let mockScheme: 'light' | 'dark' = 'light';
jest.mock('@/hooks/useEffectiveScheme', () => ({ useEffectiveScheme: () => mockScheme }));

const YOGA_DARK = 'https://ik.imagekit.io/d/categories/icons/yoga-dark.png';
const ALL_DARK = 'https://ik.imagekit.io/d/categories/all/all-dark.png';
const WELL_LIGHT = 'https://ik.imagekit.io/d/wellness-light.png';
const WELL_DARK = 'https://ik.imagekit.io/d/wellness-dark.png';
const YOGA_LIGHT = 'https://ik.imagekit.io/d/yoga-light.png';
const ALL_LIGHT = 'https://ik.imagekit.io/d/all-light.png';

const categories: VibeCategory[] = [
  {
    id: 'well',
    name: 'Wellness',
    icon: WELL_LIGHT,
    iconLayout: null,
    subs: [{ id: 'yoga', name: 'Yoga', icon: YOGA_LIGHT }],
  },
  { id: 'games', name: 'Games', icon: undefined, iconLayout: null, subs: [] },
];
/** Dark icons as a light-mode viewer gets them: only on an accent fill. */
const darkIcons = {
  of: (id: string, onAccent = false) =>
    onAccent ? ({ well: WELL_DARK } as Record<string, string>)[id] : undefined,
  all: (onAccent = false) => (onAccent ? ALL_DARK : undefined),
};
const uriOf = (testID: string) => screen.getByTestId(testID).props.source?.uri;

beforeEach(() => {
  mockRequest.mockReset();
  mockScheme = 'light';
  useCategoryDarkIconsStore.setState({ data: undefined, isLoading: false, error: undefined });
});

describe('HomeVibeChips dark-mode icons', () => {
  it('draws the dark icon on the selected tile and the light icon on the rest', () => {
    renderWithProviders(
      <HomeVibeChips
        categories={categories}
        selectedId="well"
        onSelect={jest.fn()}
        allIcon={ALL_LIGHT}
        darkIcons={darkIcons}
      />,
    );
    expect(uriOf('vibe-chip-well-image')).toBe(WELL_DARK);
    expect(uriOf('vibe-chip-all-image')).toBe(ALL_LIGHT);
    // The sub-category pill's circle is not an accent fill: it keeps its light icon.
    expect(uriOf('vibe-sub-yoga-icon-image')).toBe(YOGA_LIGHT);
    // A category with no icon at all keeps the glyph fallback.
    expect(screen.queryByTestId('vibe-chip-games-image')).toBeNull();
  });

  it('draws the All tab dark icon while All is selected', () => {
    renderWithProviders(
      <HomeVibeChips
        categories={categories}
        selectedId=""
        onSelect={jest.fn()}
        allIcon={ALL_LIGHT}
        darkIcons={darkIcons}
      />,
    );
    expect(uriOf('vibe-chip-all-image')).toBe(ALL_DARK);
    expect(uriOf('vibe-chip-well-image')).toBe(WELL_LIGHT);
  });

  it('keeps every icon as set when no dark icons are given', () => {
    renderWithProviders(
      <HomeVibeChips categories={categories} selectedId="well" onSelect={jest.fn()} />,
    );
    expect(uriOf('vibe-chip-well-image')).toBe(WELL_LIGHT);
  });
});

describe('useCategoryDarkIcons', () => {
  const answer = {
    categories: [
      { id: 'c1', icon_dark: YOGA_DARK },
      { id: 'c2', icon_dark: '' },
    ],
    branding: { home_all_vibe_icon_dark_url: ALL_DARK },
  };

  it('answers the dark icons in dark mode for every tile, selected or not', async () => {
    mockScheme = 'dark';
    mockRequest.mockResolvedValue(answer);
    const { result } = renderHook(() => useCategoryDarkIcons());
    await waitFor(() => expect(result.current.of('c1')).toBe(YOGA_DARK));
    expect(result.current.of('c1', true)).toBe(YOGA_DARK);
    expect(result.current.all()).toBe(ALL_DARK);
    // A blank dark icon keeps `icon`.
    expect(result.current.of('c2')).toBeUndefined();
  });

  it('answers them in light mode only on an accent fill (a selected tile)', async () => {
    mockRequest.mockResolvedValue(answer);
    const { result } = renderHook(() => useCategoryDarkIcons());
    await waitFor(() => expect(result.current.of('c1', true)).toBe(YOGA_DARK));
    expect(result.current.of('c1')).toBeUndefined();
    expect(result.current.all(true)).toBe(ALL_DARK);
    expect(result.current.all()).toBeUndefined();
  });

  it('answers nothing, so every chip keeps its icon, when an older server refuses the query', async () => {
    mockScheme = 'dark';
    mockRequest.mockRejectedValue(new Error('Cannot query field "icon_dark"'));
    const { result } = renderHook(() => useCategoryDarkIcons());
    await waitFor(() => expect(useCategoryDarkIconsStore.getState().error).toBeTruthy());
    expect(result.current.of('c1')).toBeUndefined();
    expect(result.current.all()).toBeUndefined();
  });
});
