import '@testing-library/jest-dom/vitest';
import { describe, expect, it, vi } from 'vitest';
import { render, renderHook, screen, waitFor } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing/react';
import { type MockedResponse } from '@apollo/client/testing';
import type { ReactNode } from 'react';
import HomeVibeChips from '../HomeVibeChips';
import LineIcon from '../../../components/LineIcon';
import { CATEGORY_LINE_ICONS, useCategoryLineIcons } from '../../../hooks/useCategoryLineIcons';

vi.mock('../../../i18n/useTranslation', () => ({
  useTranslation: () => ({ t: (key: string, opts?: { vars?: Record<string, string> }) => (opts?.vars?.name ? `${key}:${opts.vars.name}` : key) }),
}));

const URL_YOGA = 'https://ik.imagekit.io/d/categories/line-icons/yoga.png';

describe('LineIcon', () => {
  it('paints the icon as a mask over the current text colour, hidden from screen readers', () => {
    render(<LineIcon url={URL_YOGA} size={16} testId="li" />);
    const icon = screen.getByTestId('li');
    expect(icon).toHaveAttribute('aria-hidden', 'true');
    // The rule MUI generates for it: currentColor under the icon as a mask.
    const css = Array.from(document.querySelectorAll('style'), (s) => s.textContent).join('');
    expect(css).toContain(`mask-image:url("${URL_YOGA}")`);
    expect(css).toContain('mask-size:contain');
    expect(css).toContain('mask-repeat:no-repeat');
    expect(css).toContain('background-color:currentColor');
  });
});

describe('useCategoryLineIcons', () => {
  const wrap = (mocks: MockedResponse[]) =>
    function Wrapper({ children }: { children: ReactNode }) {
      return <MockedProvider mocks={mocks}>{children}</MockedProvider>;
    };

  it('maps each category with a line icon, and the All tab', async () => {
    const mocks = [
      {
        request: { query: CATEGORY_LINE_ICONS },
        result: {
          data: {
            categories: [
              { __typename: 'Category', id: 'c1', line_icon_url: URL_YOGA },
              { __typename: 'Category', id: 'c2', line_icon_url: '' },
            ],
            branding: { __typename: 'Branding', home_all_vibe_line_icon_url: 'https://ik.imagekit.io/d/all.png' },
          },
        },
      },
    ];
    const { result } = renderHook(() => useCategoryLineIcons(), { wrapper: wrap(mocks) });
    await waitFor(() => expect(result.current.of('c1')).toBe(URL_YOGA));
    expect(result.current.of('c2')).toBeUndefined();
    expect(result.current.all).toBe('https://ik.imagekit.io/d/all.png');
  });

  it('answers no icons (pictures stay) when an older server refuses the query', async () => {
    const mocks = [{ request: { query: CATEGORY_LINE_ICONS }, error: new Error('Cannot query field "line_icon_url"') }];
    const { result } = renderHook(() => useCategoryLineIcons(), { wrapper: wrap(mocks) });
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(result.current.of('c1')).toBeUndefined();
    expect(result.current.all).toBeUndefined();
  });
});

describe('HomeVibeChips with line icons', () => {
  const categories = [
    { id: 'well', name: 'Wellness', icon: 'https://ik.imagekit.io/d/old.png', subs: [{ id: 'yoga', name: 'Yoga', icon: null }] },
    { id: 'games', name: 'Games', icon: null, subs: [] },
  ];
  const lineIcons = {
    of: (id: string) => ({ well: 'https://ik.imagekit.io/d/wellness.png', yoga: URL_YOGA })[id],
    all: 'https://ik.imagekit.io/d/all.png',
  };

  it('draws the tinted line icon for All, a category and a sub-category, and the old icon elsewhere', () => {
    render(<HomeVibeChips categories={categories} selectedId="well" onSelect={vi.fn()} lineIcons={lineIcons} />);
    expect(screen.getByTestId('vibe-chip-all-line-icon')).toBeInTheDocument();
    expect(screen.getByTestId('vibe-chip-well-line-icon')).toBeInTheDocument();
    expect(screen.queryByTestId('vibe-chip-games-line-icon')).toBeNull();
    expect(screen.getByTestId('vibe-sub-yoga-icon')).toBeInTheDocument();
  });

  it('keeps the pictures when no line icons are given', () => {
    render(<HomeVibeChips categories={categories} selectedId="" onSelect={vi.fn()} />);
    expect(screen.queryByTestId('vibe-chip-all-line-icon')).toBeNull();
    expect(screen.queryByTestId('vibe-chip-well-line-icon')).toBeNull();
  });
});
