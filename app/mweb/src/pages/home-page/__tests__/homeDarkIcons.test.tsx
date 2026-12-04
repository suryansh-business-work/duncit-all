import '@testing-library/jest-dom/vitest';
import { describe, expect, it, vi } from 'vitest';
import { render, renderHook, screen, waitFor } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing/react';
import { type MockedResponse } from '@apollo/client/testing';
import { ThemeProvider, createTheme } from '@mui/material';
import type { ReactNode } from 'react';
import HomeVibeChips from '../HomeVibeChips';
import { CATEGORY_DARK_ICONS, useCategoryDarkIcons } from '../../../hooks/useCategoryDarkIcons';

vi.mock('../../../i18n/useTranslation', () => ({
  useTranslation: () => ({ t: (key: string, opts?: { vars?: Record<string, string> }) => (opts?.vars?.name ? `${key}:${opts.vars.name}` : key) }),
}));

const YOGA_DARK = 'https://ik.imagekit.io/d/categories/icons/yoga-dark.png';
const ALL_DARK = 'https://ik.imagekit.io/d/categories/all/all-dark.png';

const ICONS = {
  request: { query: CATEGORY_DARK_ICONS },
  result: {
    data: {
      categories: [
        { __typename: 'Category', id: 'c1', icon_dark: YOGA_DARK },
        { __typename: 'Category', id: 'c2', icon_dark: '' },
      ],
      branding: { __typename: 'Branding', home_all_vibe_icon_dark_url: ALL_DARK },
    },
  },
};

const wrap = (mocks: MockedResponse[], mode: 'light' | 'dark') =>
  function Wrapper({ children }: { children: ReactNode }) {
    return (
      <ThemeProvider theme={createTheme({ palette: { mode } })}>
        <MockedProvider mocks={mocks}>{children}</MockedProvider>
      </ThemeProvider>
    );
  };

describe('useCategoryDarkIcons', () => {
  it('answers the dark icons in dark mode, for every tile whether selected or not', async () => {
    const { result } = renderHook(() => useCategoryDarkIcons(), { wrapper: wrap([ICONS], 'dark') });
    await waitFor(() => expect(result.current.of('c1')).toBe(YOGA_DARK));
    expect(result.current.of('c1', true)).toBe(YOGA_DARK);
    expect(result.current.all()).toBe(ALL_DARK);
    // A blank dark icon, or a category the answer does not name, keeps `icon`.
    expect(result.current.of('c2')).toBeUndefined();
    expect(result.current.of('nope')).toBeUndefined();
  });

  it('answers them in light mode only on an accent fill (a selected tile)', async () => {
    const { result } = renderHook(() => useCategoryDarkIcons(), { wrapper: wrap([ICONS], 'light') });
    await waitFor(() => expect(result.current.of('c1', true)).toBe(YOGA_DARK));
    expect(result.current.of('c1')).toBeUndefined();
    expect(result.current.all(true)).toBe(ALL_DARK);
    expect(result.current.all()).toBeUndefined();
  });

  it('answers nothing (every chip keeps its icon) when an older server refuses the query', async () => {
    const mocks = [{ request: { query: CATEGORY_DARK_ICONS }, error: new Error('Cannot query field "icon_dark"') }];
    const { result } = renderHook(() => useCategoryDarkIcons(), { wrapper: wrap(mocks, 'dark') });
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(result.current.of('c1')).toBeUndefined();
    expect(result.current.all()).toBeUndefined();
  });
});

describe('HomeVibeChips with dark-mode icons', () => {
  const LIGHT = 'https://ik.imagekit.io/d/wellness-light.png';
  const categories = [
    { id: 'well', name: 'Wellness', icon: LIGHT, subs: [{ id: 'yoga', name: 'Yoga', icon: 'https://ik.imagekit.io/d/yoga-light.png' }] },
    { id: 'games', name: 'Games', icon: null, subs: [] },
  ];
  /** Dark icons as a light-mode viewer gets them: only on an accent fill. */
  const darkIcons = {
    of: (id: string, onAccent = false) => (onAccent ? ({ well: 'https://ik.imagekit.io/d/wellness-dark.png' } as Record<string, string>)[id] : undefined),
    all: (onAccent = false) => (onAccent ? ALL_DARK : undefined),
  };
  const imgIn = (testId: string) => screen.getByTestId(testId).querySelector('img')?.getAttribute('src');

  it('draws the dark icon on the selected tiles and the light icon on the rest', () => {
    render(<HomeVibeChips categories={categories} selectedId="well" onSelect={vi.fn()} allIcon="https://ik.imagekit.io/d/all-light.png" darkIcons={darkIcons} />);
    expect(imgIn('vibe-chip-well')).toBe('https://ik.imagekit.io/d/wellness-dark.png');
    expect(imgIn('vibe-chip-all')).toBe('https://ik.imagekit.io/d/all-light.png');
    // The sub-category pill's circle is not an accent fill, so it keeps its light icon.
    expect(imgIn('vibe-sub-yoga')).toBe('https://ik.imagekit.io/d/yoga-light.png');
  });

  it('draws the All tab dark icon while All is selected', () => {
    render(<HomeVibeChips categories={categories} selectedId="" onSelect={vi.fn()} allIcon="https://ik.imagekit.io/d/all-light.png" darkIcons={darkIcons} />);
    expect(imgIn('vibe-chip-all')).toBe(ALL_DARK);
    expect(imgIn('vibe-chip-well')).toBe(LIGHT);
  });

  it('keeps every icon as set when no dark icons are given', () => {
    render(<HomeVibeChips categories={categories} selectedId="well" onSelect={vi.fn()} />);
    expect(imgIn('vibe-chip-well')).toBe(LIGHT);
  });
});
