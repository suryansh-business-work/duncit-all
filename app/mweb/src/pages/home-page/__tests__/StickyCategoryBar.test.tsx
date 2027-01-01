import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import StickyCategoryBar from '../StickyCategoryBar';

const rect = (top: number, bottom: number) => () => ({ top, bottom }) as DOMRect;
const categories = [
  { id: 'music', name: 'Music', icon: 'M', subs: [{ id: 'jazz', name: 'Jazz' }] },
  { id: 'art', name: 'Art', subs: [] },
];
const darkIcons = { of: () => undefined, all: () => undefined };

function mount(over: Partial<Parameters<typeof StickyCategoryBar>[0]> = {}) {
  const scroller = document.createElement('div');
  scroller.id = 'main-scroll';
  scroller.getBoundingClientRect = rect(56, 800);
  const tiles = document.createElement('div');
  tiles.getBoundingClientRect = rect(80, 180);
  document.body.append(scroller);
  const onSelect = vi.fn();
  const view = render(
    <StickyCategoryBar
      anchor={{ current: tiles }}
      categories={categories}
      selectedId=""
      onSelect={onSelect}
      darkIcons={darkIcons}
      {...over}
    />
  );
  const scrollTilesTo = (bottom: number) =>
    act(() => {
      tiles.getBoundingClientRect = rect(bottom - 100, bottom);
      scroller.dispatchEvent(new Event('scroll'));
    });
  return { ...view, scroller, onSelect, scrollTilesTo };
}
const bar = () => screen.queryByTestId('home-sticky-categories');

afterEach(() => {
  document.getElementById('main-scroll')?.remove();
});

describe('StickyCategoryBar', () => {
  it('appears once the tiles are above the page, and leaves when they return', () => {
    const { scrollTilesTo } = mount();
    expect(bar()).toBeNull();

    scrollTilesTo(40);
    expect(bar()).toHaveTextContent('Music');
    expect(bar()).toHaveTextContent('Art');

    scrollTilesTo(120);
    expect(bar()).toBeNull();
  });

  it('picks a category, unpicks it, and goes back to all', () => {
    const { scrollTilesTo, onSelect } = mount({ selectedId: 'jazz' });
    scrollTilesTo(0);

    fireEvent.click(screen.getByTestId('sticky-chip-art'));
    fireEvent.click(screen.getByTestId('sticky-chip-all'));
    expect(onSelect.mock.calls).toEqual([['art'], ['']]);

    // A picked sub-category marks its parent.
    expect(screen.getByTestId('sticky-chip-music').className).toContain('colorPrimary');
    expect(screen.getByTestId('sticky-chip-art').className).not.toContain('colorPrimary');
  });

  it('unpicks the category that is already picked', () => {
    const { scrollTilesTo, onSelect } = mount({ selectedId: 'art' });
    scrollTilesTo(0);

    fireEvent.click(screen.getByTestId('sticky-chip-art'));

    expect(onSelect).toHaveBeenCalledWith('');
  });

  it('draws nothing when there are no categories', () => {
    const { scrollTilesTo } = mount({ categories: [] });
    scrollTilesTo(0);
    expect(bar()).toBeNull();
  });

  it('stays away with no tiles to follow, and stops listening on unmount', () => {
    const { scrollTilesTo, unmount, scroller } = mount({ anchor: { current: null } });
    const remove = vi.spyOn(scroller, 'removeEventListener');
    scrollTilesTo(0);
    expect(bar()).toBeNull();

    unmount();
    expect(remove).toHaveBeenCalledWith('scroll', expect.any(Function));
  });

  it('does nothing outside the app shell', () => {
    render(<StickyCategoryBar anchor={{ current: null }} categories={categories} selectedId="" onSelect={vi.fn()} darkIcons={darkIcons} />);
    expect(bar()).toBeNull();
  });
});
