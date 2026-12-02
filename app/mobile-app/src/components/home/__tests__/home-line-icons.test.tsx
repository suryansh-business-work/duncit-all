import { renderHook, screen, waitFor } from '@testing-library/react-native';

import { HomeVibeChips } from '@/components/home/HomeVibeChips';
import { useCategoryLineIcons } from '@/hooks/useCategoryLineIcons';
import type { VibeCategory } from '@/hooks/useHomeFeed';
import { useThemeColors } from '@/hooks/useThemeColors';
import { graphqlRequest } from '@/services/graphql.client';
import { useCategoryLineIconsStore } from '@/stores/category-line-icons.store';
import { renderWithProviders } from '@/utils/test-utils';

jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));
const mockRequest = jest.mocked(graphqlRequest);

const URL_YOGA = 'https://ik.imagekit.io/d/categories/line-icons/yoga.png';

const categories: VibeCategory[] = [
  {
    id: 'well',
    name: 'Wellness',
    icon: 'https://ik.imagekit.io/d/old.png',
    iconLayout: null,
    subs: [{ id: 'yoga', name: 'Yoga', icon: undefined }],
  },
  { id: 'games', name: 'Games', icon: undefined, iconLayout: null, subs: [] },
];
const lineIcons = {
  of: (id: string) => ({ well: 'https://ik.imagekit.io/d/wellness.png', yoga: URL_YOGA })[id],
  all: 'https://ik.imagekit.io/d/all.png',
};

beforeEach(() => {
  mockRequest.mockReset();
  useCategoryLineIconsStore.setState({ data: undefined, isLoading: false, error: undefined });
});

describe('HomeVibeChips line icons', () => {
  it('tints the line icon to the chip ink for All, a category and a sub-category, and keeps pictures elsewhere', () => {
    let ink = '';
    function Probe() {
      ink = useThemeColors().color;
      return null;
    }
    renderWithProviders(
      <>
        <Probe />
        <HomeVibeChips
          categories={categories}
          selectedId="well"
          onSelect={jest.fn()}
          lineIcons={lineIcons}
        />
      </>,
    );
    expect(screen.getByTestId('vibe-chip-all-line-icon').props.tintColor).toBe(ink);
    expect(screen.getByTestId('vibe-chip-well-line-icon')).toBeOnTheScreen();
    expect(screen.queryByTestId('vibe-chip-well-image')).toBeNull();
    expect(screen.queryByTestId('vibe-chip-games-line-icon')).toBeNull();
    expect(screen.getByTestId('vibe-sub-yoga-icon-line-icon')).toBeOnTheScreen();
  });

  it('draws the pictures when no line icons are given', () => {
    renderWithProviders(
      <HomeVibeChips categories={categories} selectedId="" onSelect={jest.fn()} />,
    );
    expect(screen.getByTestId('vibe-chip-well-image')).toBeOnTheScreen();
    expect(screen.queryByTestId('vibe-chip-all-line-icon')).toBeNull();
  });
});

describe('useCategoryLineIcons', () => {
  it('maps the categories that have a line icon, and the All tab', async () => {
    mockRequest.mockResolvedValue({
      categories: [
        { id: 'c1', line_icon_url: URL_YOGA },
        { id: 'c2', line_icon_url: '' },
      ],
      branding: { home_all_vibe_line_icon_url: 'https://ik.imagekit.io/d/all.png' },
    });
    const { result } = renderHook(() => useCategoryLineIcons());
    await waitFor(() => expect(result.current.of('c1')).toBe(URL_YOGA));
    expect(result.current.of('c2')).toBeUndefined();
    expect(result.current.all).toBe('https://ik.imagekit.io/d/all.png');
  });

  it('answers no icons, so the pictures stay, when an older server refuses the query', async () => {
    mockRequest.mockRejectedValue(new Error('Cannot query field "line_icon_url"'));
    const { result } = renderHook(() => useCategoryLineIcons());
    await waitFor(() => expect(useCategoryLineIconsStore.getState().error).toBeTruthy());
    expect(result.current.of('c1')).toBeUndefined();
    expect(result.current.all).toBeUndefined();
  });
});
