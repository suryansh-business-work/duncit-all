/**
 * What is drawn over the picture or beside it: the subtitle line, the playback
 * numbers, the tap mark, the next-video preload and the count chips.
 */
import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { createTheme } from '@mui/material/styles';
import LearningCaptionOverlay from '../src/learning-player/LearningCaptionOverlay';
import LearningCountChips, { compactCount } from '../src/learning-player/LearningCountChips';
import LearningPreload from '../src/learning-player/LearningPreload';
import LearningStatsOverlay from '../src/learning-player/LearningStatsOverlay';
import LearningTapFlash, { type FlashKind } from '../src/learning-player/LearningTapFlash';
import { DEFAULT_CAPTION_STYLE, type CaptionStyle } from '../src/learning-player/learningStyle';
import { scrim } from '../src/learning-player/learningStyles';
import { asDeclared, declaredStyle } from './helpers/declaredStyle';

const theme = createTheme();

describe('LearningCaptionOverlay', () => {
  const mount = (style: Partial<CaptionStyle> = {}, over: { line?: string | null; inset?: number; compact?: boolean } = {}) => {
    render(
      <LearningCaptionOverlay
        line={over.line === undefined ? 'Open the Venue Studio' : over.line}
        captionStyle={{ ...DEFAULT_CAPTION_STYLE, ...style }}
        inset={over.inset ?? 64}
        compact={over.compact}
      />,
    );
    const caption = screen.getByTestId('learning-caption');
    return { caption, place: caption.parentElement as HTMLElement };
  };

  it.each([null, ''])('draws nothing for the line %j', (line) => {
    const { container } = render(<LearningCaptionOverlay line={line} captionStyle={DEFAULT_CAPTION_STYLE} inset={64} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('shows the line, keeping its line breaks, without catching the pointer', () => {
    const { caption, place } = mount({}, { line: 'First\nSecond' });
    expect(caption.textContent).toBe('First\nSecond');
    expect(declaredStyle(caption, 'white-space')).toBe('pre-line');
    expect(declaredStyle(place, 'pointer-events')).toBe('none');
  });

  it.each([
    ['white', theme.palette.common.white],
    ['yellow', theme.palette.warning.light],
    ['cyan', theme.palette.info.light],
    ['green', theme.palette.success.light],
  ] as const)('colours the %s line from the theme', (color, expected) => {
    const { caption } = mount({ color });
    expect(declaredStyle(caption, 'color')).toBe(asDeclared('color', expected));
  });

  it('puts a dim wash behind the line, and no shadow', () => {
    const { caption } = mount({ background: 'dim' });
    expect(declaredStyle(caption, 'background-color')).toBe(scrim(theme));
    expect(declaredStyle(caption, 'text-shadow')).toBe('none');
  });

  it('puts a solid black behind the line, and no shadow', () => {
    const { caption } = mount({ background: 'solid' });
    expect(declaredStyle(caption, 'background-color')).toBe(asDeclared('background-color', theme.palette.common.black));
    expect(declaredStyle(caption, 'text-shadow')).toBe('none');
  });

  it('draws the line without a background but with a shadow so it still reads', () => {
    const { caption } = mount({ background: 'none' });
    expect(declaredStyle(caption, 'background-color')).toBe('transparent');
    expect(declaredStyle(caption, 'text-shadow')).toBe(`0 0 ${theme.spacing(0.5)} ${theme.palette.common.black}`);
  });

  it.each([
    ['sm', 0.9],
    ['md', 1.15],
    ['lg', 1.5],
    ['xl', 2],
  ] as const)('sizes the %s line as %s times body text', (size, scale) => {
    const { caption } = mount({ size });
    expect(declaredStyle(caption, 'font-size')).toBe(asDeclared('font-size', `calc(${scale} * ${theme.typography.body1.fontSize})`));
  });

  it('shrinks the line in the floating player', () => {
    const { caption } = mount({ size: 'lg' }, { compact: true });
    const scale = Number(/calc\(([\d.]+)rem\)/.exec(declaredStyle(caption, 'font-size'))?.[1]);
    expect(theme.typography.body1.fontSize).toBe('1rem');
    expect(scale).toBeCloseTo(1.5 * 0.6);
  });

  it('keeps a bottom line clear of the controls while they show', () => {
    const { place } = mount({ position: 'bottom' }, { inset: 64 });
    expect(declaredStyle(place, 'bottom')).toBe('calc(80px)');
    expect(declaredStyle(place, 'top')).toBe('');
  });

  it('lets a bottom line drop to the edge when nothing is under it', () => {
    const { place } = mount({ position: 'bottom' }, { inset: 0 });
    expect(declaredStyle(place, 'bottom')).toBe(theme.spacing(2));
  });

  it('puts a top line at the top edge, whatever the controls do', () => {
    const { place } = mount({ position: 'top' }, { inset: 64 });
    expect(declaredStyle(place, 'top')).toBe(theme.spacing(2));
    expect(declaredStyle(place, 'bottom')).toBe('');
  });
});

describe('LearningStatsOverlay', () => {
  const rowsOf = (container: HTMLElement) =>
    Array.from(container.querySelectorAll('dt')).map((term) => [term.textContent, term.nextElementSibling?.textContent]);

  it('lists the numbers behind the playback, each with its name', () => {
    const { container } = render(
      <LearningStatsOverlay
        stats={{ resolution: '1280 × 720', droppedFrames: 3, totalFrames: 100, bufferAhead: 4.5 }}
        position={65}
        duration={125}
        speed={1.5}
        volume={1.25}
        quality="Auto (720p)"
        language="English"
      />,
    );
    expect(screen.getByTestId('learning-stats').tagName).toBe('DL');
    expect(rowsOf(container)).toEqual([
      ['Picture', '1280 × 720'],
      ['Quality', 'Auto (720p)'],
      ['Language', 'English'],
      ['Time', '1:05 / 2:05'],
      ['Speed', '1.5x'],
      ['Volume', '125%'],
      ['Loaded ahead', '4.5s'],
      ['Dropped frames', '3 / 100'],
    ]);
  });

  it('shows a dash for a picture size that is not known yet and rounds the volume', () => {
    const { container } = render(
      <LearningStatsOverlay stats={{ resolution: '', droppedFrames: 0, totalFrames: 0, bufferAhead: 0 }} position={0} duration={0} speed={1} volume={0.333} quality="Original" language="Hindi" />,
    );
    const rows = Object.fromEntries(rowsOf(container) as [string, string][]);
    expect(rows.Picture).toBe('-');
    expect(rows.Volume).toBe('33%');
    expect(rows.Time).toBe('0:00 / 0:00');
    expect(rows['Dropped frames']).toBe('0 / 0');
  });
});

describe('LearningTapFlash', () => {
  it.each([
    ['play', 'PlayArrowIcon', '50%'],
    ['pause', 'PauseIcon', '50%'],
    ['back', 'Replay10Icon', '16%'],
    ['forward', 'Forward10Icon', '84%'],
    ['fullscreen', 'FullscreenIcon', '50%'],
  ] as [FlashKind, string, string][])('draws the %s mark with its icon, at its place', (kind, icon, left) => {
    render(<LearningTapFlash kind={kind} />);
    const flash = screen.getByTestId('learning-tap-flash');
    expect(flash).toHaveAttribute('data-kind', kind);
    expect(flash).toHaveAttribute('aria-hidden', 'true');
    expect(within(flash).getByTestId(icon)).toBeInTheDocument();
    expect(declaredStyle(flash, 'left')).toBe(left);
    expect(declaredStyle(flash, 'pointer-events')).toBe('none');
  });
});

describe('LearningPreload', () => {
  it('draws nothing without an address', () => {
    const { container } = render(<LearningPreload />);
    expect(container).toBeEmptyDOMElement();
  });

  it('fetches only the start of the next video, muted and out of sight', () => {
    render(<LearningPreload url="https://cdn.test/next.mp4" />);
    const video = screen.getByTestId('learning-preload') as HTMLVideoElement;
    expect(video).toHaveAttribute('src', 'https://cdn.test/next.mp4');
    expect(video).toHaveAttribute('preload', 'metadata');
    expect(video.muted).toBe(true);
    expect(video).toHaveAttribute('hidden');
    expect(video).toHaveAttribute('aria-hidden', 'true');
    expect(video).toHaveAttribute('tabindex', '-1');
  });

  it('buffers the other language of the playing video', () => {
    render(<LearningPreload url="https://cdn.test/hindi.mp4" eager />);
    expect(screen.getByTestId('learning-preload-language')).toHaveAttribute('preload', 'auto');
  });
});

describe('compactCount', () => {
  it('shortens thousands and millions', () => {
    expect(compactCount(1200, 'en-US')).toBe('1.2K');
    expect(compactCount(1200, 'en-IN')).toBe('1.2K');
    expect(compactCount(1_000_000, 'en-US')).toBe('1M');
    expect(compactCount(999, 'en-US')).toBe('999');
  });

  it.each([0, -5, Number.NaN, Number.POSITIVE_INFINITY])('reads %s as 0', (count) => {
    expect(compactCount(count, 'en-US')).toBe('0');
  });
});

describe('LearningCountChips', () => {
  it('shows the views, likes and comments, in that order, in short form', () => {
    render(<LearningCountChips counts={{ views: 1200, likes: 1, comments: 0 }} />);
    const items = within(screen.getByTestId('learning-count-chips')).getAllByRole('listitem');
    expect(items.map((item) => item.textContent)).toEqual(['1.2K', '1', '0']);
    expect(screen.getByRole('list')).toBe(screen.getByTestId('learning-count-chips'));
  });

  it('shows a count that is not a positive number as 0', () => {
    render(<LearningCountChips counts={{ views: Number.NaN, likes: -3, comments: Number.POSITIVE_INFINITY }} />);
    const items = within(screen.getByTestId('learning-count-chips')).getAllByRole('listitem');
    expect(items.map((item) => item.textContent)).toEqual(['0', '0', '0']);
  });

  it('reads each count out in full for a screen reader, with its plural', () => {
    render(<LearningCountChips counts={{ views: 1200, likes: 1, comments: 0 }} />);
    expect(screen.getByRole('listitem', { name: '1200 views' })).toBeInTheDocument();
    expect(screen.getByRole('listitem', { name: '1 like' })).toBeInTheDocument();
    expect(screen.getByRole('listitem', { name: '0 comments' })).toBeInTheDocument();
  });
});
