import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import AdTile from '../../AdTile';
import type { PublicAd } from '../../useActiveAds';

vi.mock('../../AdMedia', () => ({ default: () => <div data-testid="media" /> }));
const ad = { id: 'a1', ad_title: 'Clay studio' } as unknown as PublicAd;

describe('AdTile', () => {
  it('says "Sponsored" in the caption size, outside the circle that would cut it', () => {
    render(<AdTile ad={ad} onOpen={vi.fn()} />);
    const badge = screen.getByTestId('ad-tile-sponsored');
    expect(badge).toHaveTextContent('Sponsored');
    expect(badge).toHaveClass('MuiTypography-caption');
    expect(Number.parseFloat(getComputedStyle(badge).fontSize)).toBeGreaterThanOrEqual(12);
    expect(screen.getByTestId('media').parentElement).not.toContainElement(badge);
    expect(screen.getByText('Clay studio')).toBeInTheDocument();
  });

  it('opens by tap and by keyboard, and falls back to the word itself without a title', () => {
    const onOpen = vi.fn();
    render(<AdTile ad={{ ...ad, ad_title: null } as unknown as PublicAd} onOpen={onOpen} />);
    const tile = screen.getByTestId('ad-tile');
    fireEvent.click(tile);
    fireEvent.keyDown(tile, { key: 'Enter' });
    fireEvent.keyDown(tile, { key: 'a' });
    expect(onOpen).toHaveBeenCalledTimes(2);
    expect(screen.getAllByText('Sponsored')).toHaveLength(1);
    expect(screen.getByTestId('ad-tile-sponsored')).toHaveTextContent('Sponsored');
  });
});
