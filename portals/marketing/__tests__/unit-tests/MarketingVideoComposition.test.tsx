import type { CSSProperties, ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { EndCardLayer } from '../../src/pages/reels/composition/EndCardLayer';
import { LowerThirdLayer } from '../../src/pages/reels/composition/LowerThirdLayer';
import { MarketingVideoComposition } from '../../src/pages/reels/composition/MarketingVideoComposition';
import { WatermarkLayer } from '../../src/pages/reels/composition/WatermarkLayer';
import { logoEntrance, stripEntrance } from '../../src/pages/reels/composition/motion';
import { videoDurationInFrames } from '../../src/pages/reels/composition/timing';
import type { ReelEndCard, ReelLowerThird } from '../../src/pages/reels/types';
import { reelAsset, reelBrand, reelScene, reelSpec } from '../mocks/reel-apollo-mock';

/** The frame the composition is "on" — Remotion's clock, set by each test. */
const clock = vi.hoisted(() => ({ frame: 0 }));

vi.mock('remotion', async (importOriginal) => ({
  ...(await importOriginal<typeof import('remotion')>()),
  AbsoluteFill: ({ children, style, ...rest }: { children?: ReactNode; style?: CSSProperties }) => (
    <div style={style} {...rest}>
      {children}
    </div>
  ),
  Img: ({ src, style }: { src: string; style?: CSSProperties }) => <img data-testid="picture" src={src} alt="" style={style} />,
  Sequence: ({ children, from, durationInFrames }: { children?: ReactNode; from: number; durationInFrames: number }) => (
    <div data-testid="window" data-from={from} data-frames={durationInFrames}>
      {children}
    </div>
  ),
  useCurrentFrame: () => clock.frame,
  useVideoConfig: () => ({ fps: 30 }),
}));
vi.mock('../../src/pages/reels/composition/ReelComposition', () => ({ ReelComposition: () => <div data-testid="reel" /> }));

const strip = (over: Partial<ReelLowerThird> = {}): ReelLowerThird => ({ id: 'l1', title: 'Duncit', subtitle: 'duncit.com', side: 'LEFT', start_ms: 1000, duration_ms: 3000, ...over });
const card = (over: Partial<ReelEndCard> = {}): ReelEndCard => ({
  headline: 'New city. No people?',
  button_label: 'Join a pod',
  link_text: 'duncit.com/pods',
  duration_ms: 3000,
  background: '#000000',
  color: '#FFFFFF',
  logo_asset_id: 'logo',
  logo_animation: 'POP',
  ...over,
});
const logo = reelAsset({ id: 'logo', kind: 'IMAGE', url: 'https://ik.imagekit.io/duncit/logo.png' });
const twoScenes = [reelScene({ id: 's1', duration_ms: 2000 }), reelScene({ id: 's2', duration_ms: 2000 })];

beforeEach(() => {
  clock.frame = 0;
});

describe('how long a video is', () => {
  it('is its scenes, and its closing card after them', () => {
    expect(videoDurationInFrames(reelSpec({ scenes: twoScenes }))).toBe(120);
    expect(videoDurationInFrames(reelSpec({ scenes: twoScenes, end_card: card({ duration_ms: 2000 }) }))).toBe(180);
    expect(videoDurationInFrames(reelSpec())).toBe(1);
  });
});

describe('MarketingVideoComposition', () => {
  it('is exactly the reel when a brand put nothing on it', () => {
    render(<MarketingVideoComposition spec={reelSpec({ scenes: twoScenes })} assets={[]} />);
    expect(screen.getByTestId('reel')).toBeInTheDocument();
    expect(screen.queryByTestId('window')).not.toBeInTheDocument();
  });

  it('lays each strip over the scenes for its own time, never past them, and the card after', () => {
    const spec = reelSpec({ scenes: twoScenes, lower_thirds: [strip(), strip({ id: 'l2', start_ms: 3000, duration_ms: 9000 })], end_card: card() });
    render(<MarketingVideoComposition spec={spec} assets={[logo]} />);
    const windows = screen.getAllByTestId('window').map((item) => [item.dataset.from, item.dataset.frames]);
    expect(windows).toEqual([['30', '90'], ['90', '30'], ['120', '90']]);
    expect(within(screen.getByTestId('reel-end-card')).getByTestId('picture')).toHaveAttribute('src', logo.url);
  });

  it('shows the card without a logo whose picture has left the reel', () => {
    render(<MarketingVideoComposition spec={reelSpec({ scenes: twoScenes, end_card: card() })} assets={[]} />);
    expect(screen.queryByTestId('picture')).not.toBeInTheDocument();
    expect(screen.getByText('Join a pod')).toBeInTheDocument();
  });
});

describe('a name strip', () => {
  it('wears the brand’s colour with ink that reads on it, on its own side', () => {
    const { rerender } = render(<LowerThirdLayer strip={strip()} frames={90} accent="#FFEE00" />);
    expect(screen.getByTestId('reel-lower-third')).toHaveStyle({ backgroundColor: '#FFEE00', color: '#000000' });
    expect(screen.getByTestId('reel-lower-third').parentElement).toHaveStyle({ alignItems: 'flex-start' });
    rerender(<LowerThirdLayer strip={strip({ side: 'RIGHT', subtitle: '' })} frames={90} accent="" />);
    expect(screen.getByTestId('reel-lower-third')).toHaveStyle({ backgroundColor: '#111111', color: '#FFFFFF' });
    expect(screen.getByTestId('reel-lower-third').parentElement).toHaveStyle({ alignItems: 'flex-end' });
    expect(screen.queryByText('duncit.com')).not.toBeInTheDocument();
  });

  it('comes in from its own side and is gone by its last frame', () => {
    expect(stripEntrance(0, 90, 30, false)).toEqual({ opacity: 0, transform: 'translateX(-180px)' });
    expect(stripEntrance(0, 90, 30, true)).toEqual({ opacity: 0, transform: 'translateX(180px)' });
    expect(stripEntrance(60, 90, 30, false).opacity).toBeCloseTo(1, 2);
    expect(stripEntrance(90, 90, 30, false).opacity).toBe(0);
  });
});

describe('the closing card', () => {
  it('draws only what it was given', () => {
    clock.frame = 60;
    render(<EndCardLayer card={card({ headline: '', link_text: '' })} logo={undefined} accent="#FF5A1F" />);
    expect(screen.getByText('Join a pod')).toHaveStyle({ backgroundColor: '#FF5A1F' });
    expect(screen.queryByText('New city. No people?')).not.toBeInTheDocument();
  });

  it('draws the button in the card’s own colour when the brand has none, and none without words for it', () => {
    const { rerender } = render(<EndCardLayer card={card()} logo={logo} accent="" />);
    expect(screen.getByText('Join a pod')).toHaveStyle({ backgroundColor: '#FFFFFF', color: '#000000' });
    rerender(<EndCardLayer card={card({ button_label: '' })} logo={logo} accent="" />);
    expect(screen.queryByText('Join a pod')).not.toBeInTheDocument();
    expect(screen.getByText('duncit.com/pods')).toBeInTheDocument();
  });

  it('brings the button and the address in after the headline', () => {
    clock.frame = 5;
    render(<EndCardLayer card={card()} logo={logo} accent="" />);
    expect(Number(screen.getByText('New city. No people?').style.opacity)).toBeGreaterThan(0);
    expect(screen.getByText('Join a pod').style.opacity).toBe('0');
    expect(screen.getByText('duncit.com/pods').style.opacity).toBe('0');
  });
});

describe('a logo arriving', () => {
  it('is there at once, fades, pops or slides', () => {
    expect(logoEntrance('NONE', 0, 30)).toEqual({});
    expect(logoEntrance('FADE', 0, 30)).toEqual({ opacity: 0 });
    expect(logoEntrance('POP', 0, 30)).toMatchObject({ opacity: 0, transform: 'scale(0.6)' });
    expect(logoEntrance('SLIDE', 0, 30)).toEqual({ opacity: 0, transform: 'translateX(-120px)' });
    expect(logoEntrance('SLIDE', 30, 30)).toEqual({ opacity: 1, transform: 'translateX(0px)' });
  });

  it('is added to where a centred watermark is placed, not put in its place', () => {
    const brand = reelBrand({ watermark_asset_id: 'logo', watermark_corner: 'CENTER', watermark_animation: 'SLIDE' });
    const { rerender } = render(<WatermarkLayer brand={brand} asset={logo} />);
    expect(screen.getByTestId('picture').style.transform).toBe('translate(-50%, -50%) translateX(-120px)');
    rerender(<WatermarkLayer brand={reelBrand({ watermark_asset_id: 'logo', watermark_corner: 'TOP_LEFT' })} asset={logo} />);
    expect(screen.getByTestId('picture').style.transform).toBe('');
  });
});
