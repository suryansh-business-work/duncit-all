import '@testing-library/jest-dom/vitest';
import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderSuperCategoryMark } from '../superCategoryIcon';

const LINE = 'https://ik.test/categories/line_icons/games.png';

class Probe {
  static made: Probe[] = [];
  onerror: (() => void) | null = null;
  crossOrigin = '';
  src = '';
  constructor() {
    Probe.made.push(this);
  }
}

beforeEach(() => {
  Probe.made = [];
  vi.stubGlobal('Image', Probe);
});
afterEach(() => vi.unstubAllGlobals());

const draw = (src: string) => render(<>{renderSuperCategoryMark(src, 20)}</>);

describe('a category line icon', () => {
  it('is painted through a mask in the text colour, so it follows the theme', () => {
    draw(LINE);
    const mark = screen.getByTestId('tinted-picture');
    expect(mark).toHaveStyle({ width: '20px', height: '20px' });
    // jsdom does not compute `currentColor`, so the declaration itself is read.
    expect(mark.getAttribute('style')).toMatch(/background-color: currentcolor/i);
    expect(mark.getAttribute('style')).toContain(LINE);
    // The probe asks the way a mask does.
    expect(Probe.made[0]).toMatchObject({ crossOrigin: 'anonymous', src: LINE });
  });

  it('falls back to the picture itself where a mask may not read the file, and remembers it', () => {
    const blocked = 'https://other.test/categories/line_icons/a.png';
    const { container, unmount } = draw(blocked);
    act(() => Probe.made[0].onerror?.());
    expect(screen.queryByTestId('tinted-picture')).not.toBeInTheDocument();
    expect(container.querySelector('img')).toHaveAttribute('src', blocked);

    unmount();
    draw(blocked);
    expect(screen.queryByTestId('tinted-picture')).not.toBeInTheDocument();
  });

  it('stops listening once it is gone', () => {
    const { unmount } = draw('https://ik.test/categories/line_icons/b.png');
    unmount();
    expect(Probe.made[0].onerror).toBeNull();
  });

  it('leaves any other picture as it was uploaded', () => {
    const { container } = draw('https://ik.test/categories/photo.png');
    expect(screen.queryByTestId('tinted-picture')).not.toBeInTheDocument();
    expect(container.querySelector('img')).toBeInTheDocument();
  });
});
