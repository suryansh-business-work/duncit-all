import type { CSSProperties, ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ClipLayer } from '../../src/pages/app-web-simulator/composition/ClipLayer';
import { FONT_FAMILY, INK, inkOn, unit } from '../../src/pages/app-web-simulator/composition/look';
import { BlurLayer, CaptionLayer, CardLayer, ImageLayer, TextLayer, TouchLayer, WatermarkLayer, spokenWord } from '../../src/pages/app-web-simulator/composition/OverlayLayers';
import { EMPTY_PROPS, RemotionRoot, videoMetadata } from '../../src/pages/app-web-simulator/composition/remotion/RemotionRoot';
import { SimulatorVideo } from '../../src/pages/app-web-simulator/composition/SimulatorVideo';
import * as time from '../../src/pages/app-web-simulator/composition/timeline';
import { blur, clip, fullTimeline, image, projectOf, sound, text, timelineOf, zoom } from '../mocks/simulator-editor.mock';

/** The frame the composition is on; each test sets it. 30 frames a second, 1080 by 1920. */
const clock = vi.hoisted(() => ({ frame: 0, registerRoot: vi.fn() }));

vi.mock('remotion', async (importOriginal) => {
  const actual = await importOriginal<typeof import('remotion')>();
  interface Box { children?: ReactNode; style?: CSSProperties }
  return {
    interpolate: actual.interpolate,
    spring: actual.spring,
    registerRoot: clock.registerRoot,
    AbsoluteFill: ({ children, style, ...rest }: Box) => <div data-fill style={style} {...rest}>{children}</div>,
    Sequence: ({ children, from = 0, durationInFrames }: Box & { from?: number; durationInFrames: number }) => <section data-testid="window" data-from={from} data-frames={durationInFrames}>{children}</section>,
    OffthreadVideo: ({ style, ...props }: Record<string, unknown>) => <div data-testid="video" data-props={JSON.stringify(props)} style={style as CSSProperties} />,
    Img: ({ src, style }: { src: string; style: CSSProperties }) => <img data-testid="picture" alt="" src={src} style={style} />,
    Html5Audio: ({ volume, ...props }: { volume: (frame: number) => number; [key: string]: unknown }) => <div data-testid="sound" data-props={JSON.stringify(props)} data-volume={volume(15)} />,
    Composition: ({ id, calculateMetadata, defaultProps, ...props }: { id: string; calculateMetadata: (options: { props: unknown }) => unknown; defaultProps: unknown; [key: string]: unknown }) => (
      <div data-testid="composition" data-id={id} data-size={`${props.width}x${props.height}`} data-metadata={JSON.stringify(calculateMetadata({ props: defaultProps }))} />
    ),
    useCurrentFrame: () => clock.frame,
    useVideoConfig: () => ({ fps: 30, width: 1080, height: 1920 }),
  };
});

const at = (ms: number) => {
  clock.frame = Math.round((ms / 1000) * 30);
};
const propsOf = (element: HTMLElement) => JSON.parse(element.dataset.props ?? '{}');
const project = projectOf();
const recording = project.recordings[0];

beforeEach(() => {
  clock.frame = 0;
});

describe('time', () => {
  it('turns moments into frames and back', () => {
    expect(time.toFrames(1500, 30)).toBe(45);
    expect(time.toMs(45, 30)).toBe(1500);
  });

  it('measures clips, content and the whole video', () => {
    const timeline = timelineOf({ clips: [clip({ speed: 2 }), clip({ id: 'c2' })] });
    expect(time.clipLength(timeline.clips[0])).toBe(2000);
    expect(time.contentLength(timeline)).toBe(6000);
    expect(time.placeClips(timeline.clips).map((placed) => [placed.from_ms, placed.length_ms])).toEqual([[0, 2000], [2000, 4000]]);
    const branded = withCards(true);
    expect(time.introLength(branded)).toBe(2000);
    expect(time.timelineLength(branded)).toBe(10_000);
    expect(time.timelineFrames(timelineOf({ clips: [] }))).toBe(1);
  });

  it('eases a zoom in and out, and holds it between', () => {
    const zooms = [zoom()];
    expect(time.zoomAt(zooms, 500)).toEqual({ scale: 1, x: 0.5, y: 0.5 });
    expect(time.zoomAt(zooms, 1000).scale).toBe(1);
    expect(time.zoomAt(zooms, 1175).scale).toBeCloseTo(1.5);
    expect(time.zoomAt(zooms, 2000)).toEqual({ scale: 2, x: 0.5, y: 0.25 });
  });

  it('fades a sound at both ends', () => {
    const faded = sound({ duration_ms: 4000, volume: 0.8, fade_in_ms: 1000, fade_out_ms: 1000 });
    expect(time.volumeAt(faded, 0)).toBe(0);
    expect(time.volumeAt(faded, 500)).toBeCloseTo(0.4);
    expect(time.volumeAt(faded, 2000)).toBe(0.8);
    expect(time.volumeAt(faded, 5000)).toBe(0);
    expect(time.volumeAt(sound(), 0)).toBe(1);
  });

  it('enters a clip over its transition', () => {
    expect(time.transitionAt({ transition: 'NONE', transition_ms: 500 }, 0)).toBe(1);
    expect(time.transitionAt({ transition: 'FADE', transition_ms: 0 }, 0)).toBe(1);
    expect(time.transitionAt({ transition: 'FADE', transition_ms: 500 }, 250)).toBe(0.5);
    expect(time.transitionAt({ transition: 'FADE', transition_ms: 500 }, 900)).toBe(1);
  });

  it('fits a recording whole, filling, cropped and framed', () => {
    const video = { width: 1000, height: 1000 };
    const source = { width: 500, height: 1000 };
    expect(time.fitBox(clip(), source, video)).toEqual({ width: 500, height: 1000, left: 250, top: 0 });
    expect(time.fitBox(clip({ fit: 'COVER' }), source, video)).toEqual({ width: 1000, height: 2000, left: 0, top: -500 });
    expect(time.fitBox(clip({ fit: 'COVER', frame: 'PHONE' }), source, video)).toMatchObject({ width: 440, height: 880 });
    expect(time.fitBox(clip(), { width: 1000, height: 500 }, video)).toEqual({ width: 1000, height: 500, left: 0, top: 250 });
    expect(time.fitBox(clip({ fit: 'COVER' }), { width: 1000, height: 500 }, video)).toMatchObject({ width: 2000, height: 1000 });
    expect(time.fitBox(clip({ crop: { x: 0, y: 0, width: 1, height: 0.5 } }), source, video)).toMatchObject({ width: 1000, height: 1000 });
    expect(time.fitBox(clip({ crop: { x: 0, y: 0, width: 0, height: 0 } }), source, video)).toMatchObject({ width: 500 });
  });

  it('finds where a press lands, and leaves out what the crop does', () => {
    const video = { width: 1000, height: 1000 };
    const source = { width: 500, height: 1000 };
    expect(time.pointInVideo(clip(), source, video, { x: 0, y: 0.5 })).toEqual({ x: 0.25, y: 0.5 });
    const cropped = clip({ crop: { x: 0, y: 0, width: 1, height: 0.5 } });
    expect(time.pointInVideo(cropped, source, video, { x: 0.5, y: 0.25 })).toEqual({ x: 0.5, y: 0.5 });
    for (const point of [{ x: 0.5, y: 0.9 }, { x: 0.5, y: -0.1 }, { x: -0.1, y: 0.1 }, { x: 1.1, y: 0.1 }]) {
      expect(time.pointInVideo(cropped, source, video, point)).toBeNull();
    }
    expect(time.pointInVideo(clip({ crop: { x: 0, y: 0, width: 0, height: 0 } }), source, video, { x: 0, y: 0 })).not.toBeNull();
  });

  it('lists every press at its moment in the content, and only presses', () => {
    const pressed = {
      ...recording,
      interactions: [
        { at_ms: 1000, type: 'CLICK', x: 0.5, y: 0.5 },
        { at_ms: 1500, type: 'SCROLL', x: 0.5, y: 0.5 },
        { at_ms: 7000, type: 'CLICK', x: 0.5, y: 0.5 },
        { at_ms: 1200, type: 'CLICK', x: 0.5, y: 0.9 },
      ],
    };
    const timeline = timelineOf({ clips: [clip({ id: 'gone', recording_id: 'other', end_ms: 1000 }), clip({ speed: 2, crop: { x: 0, y: 0, width: 1, height: 0.6 } })] });
    expect(time.touchesOf(timeline, [pressed]).map((touch) => touch.at_ms)).toEqual([1500]);
  });
});

describe('the look', () => {
  it('writes on a colour in whichever of black and white reads', () => {
    expect(inkOn('#FFFFFF')).toBe('#000000');
    expect(inkOn('#101014')).toBe(INK);
    expect(inkOn('red')).toBe(INK);
    expect(unit({ width: 1000, height: 2000 }, 50)).toBe(50);
    expect(FONT_FAMILY).toContain('system-ui');
  });
});

describe('a clip', () => {
  it('plays its part of the recording at its speed and volume', () => {
    render(<ClipLayer clip={clip({ start_ms: 1000, end_ms: 3000, speed: 2, volume: 0.5 })} recording={recording} />);
    expect(propsOf(screen.getByTestId('video'))).toEqual({ src: recording.url, trimBefore: 30, trimAfter: 90, playbackRate: 2, volume: 0.5 });
  });

  it('draws the cropped region only', () => {
    render(<ClipLayer clip={clip({ crop: { x: 0.25, y: 0.5, width: 0.5, height: 0.25 } })} recording={recording} />);
    expect(screen.getByTestId('video')).toHaveStyle({ width: '200%', height: '400%', left: '-50%', top: '-200%' });
  });

  it('draws a crop of nothing as the whole picture', () => {
    render(<ClipLayer clip={clip({ crop: { x: 0, y: 0, width: 0, height: 0 } })} recording={recording} />);
    expect(screen.getByTestId('video')).toHaveStyle({ width: '100%', height: '100%' });
  });

  it.each([
    ['PHONE', { borderRadius: '56.16px', margin: '-15.12px' }],
    ['TABLET', { borderRadius: '36.72px', margin: '-19.44px' }],
    ['BROWSER', { borderRadius: '15.12px', marginTop: '-43.2px' }],
  ] as const)('draws a %s around the recording without moving it', (frame, style) => {
    render(<ClipLayer clip={clip({ frame })} recording={recording} />);
    expect(screen.getByTestId('video').parentElement).toHaveStyle(style);
  });

  it('comes in by fading or sliding', () => {
    at(200);
    const { rerender } = render(<ClipLayer clip={clip({ transition: 'FADE', transition_ms: 400 })} recording={recording} />);
    expect(screen.getByTestId('clip-c1')).toHaveStyle({ opacity: '0.5' });
    rerender(<ClipLayer clip={clip({ transition: 'SLIDE', transition_ms: 400 })} recording={recording} />);
    expect(screen.getByTestId('clip-c1')).toHaveStyle({ transform: 'translateX(50%)' });
  });
});

describe('what is laid over', () => {
  it('spreads a ring from a press, only while it lasts', () => {
    const touches = [{ key: 'a', at_ms: 1000, x: 0.5, y: 0.5 }];
    at(900);
    const { rerender } = render(<TouchLayer touches={touches} color="#F82C2E" />);
    expect(screen.queryByTestId('touch')).not.toBeInTheDocument();
    at(1000);
    rerender(<TouchLayer touches={touches} color="#F82C2E" />);
    expect(screen.getByTestId('touch')).toHaveStyle({ opacity: '1' });
    at(1800);
    rerender(<TouchLayer touches={touches} color="#F82C2E" />);
    expect(screen.queryByTestId('touch')).not.toBeInTheDocument();
  });

  it('hides a region at its place and time', () => {
    at(1500);
    render(<BlurLayer blurs={[blur(), blur({ id: 'later', start_ms: 4000, end_ms: 5000 })]} />);
    expect(screen.getAllByTestId('blur')).toHaveLength(1);
    expect(screen.getByTestId('blur')).toHaveStyle({ left: '108px', top: '384px', width: '540px', height: '192px' });
  });

  it('shows a picture that has a file', () => {
    render(<ImageLayer images={[image(), image({ id: 'gone', asset_id: 'missing' })]} assets={project.assets} />);
    expect(screen.getAllByTestId('picture')).toHaveLength(1);
    expect(screen.getByTestId('picture')).toHaveStyle({ width: '270px', opacity: '0.5' });
  });

  it.each([
    ['NONE', { fontWeight: '600' }],
    ['FADE', { opacity: '0.4' }],
    ['SLIDE_UP', { opacity: '0.4', transform: 'translateY(24px)' }],
  ] as const)('brings a text in by %s', (animation, style) => {
    at(1100);
    render(<TextLayer texts={[text({ animation }), text({ id: 'later', start_ms: 4000, end_ms: 5000, text: 'Later' })]} accent="#F82C2E" />);
    expect(screen.getByText('Open the app')).toHaveStyle(style);
    expect(screen.queryByText('Later')).not.toBeInTheDocument();
  });

  it('pops a callout in, on the brand’s colour', () => {
    at(1000);
    const { rerender } = render(<TextLayer texts={[text({ animation: 'POP', style: 'CALLOUT', position: 'TOP' })]} accent="#FFFFFF" />);
    expect(screen.getByText('Open the app')).toHaveStyle({ transform: 'scale(0)', color: '#000000' });
    at(1900);
    rerender(<TextLayer texts={[text({ animation: 'POP', style: 'TITLE', position: 'CENTER' })]} accent="#FFFFFF" />);
    expect(screen.getByText('Open the app').style.transform).not.toBe('scale(0)');
  });

  it('follows the words of a caption', () => {
    const cue = { start_ms: 0, end_ms: 1000, text: 'one two' };
    expect(spokenWord(cue, -5, 2)).toBe(0);
    expect(spokenWord(cue, 600, 2)).toBe(1);
    expect(spokenWord(cue, 2000, 2)).toBe(1);
    expect(spokenWord({ ...cue, end_ms: 0 }, 0, 2)).toBe(0);
    at(600);
    render(<CaptionLayer captions={{ enabled: true, style: 'HIGHLIGHT', language: 'en', cues: [cue] }} accent="#00AA55" />);
    expect(screen.getByText('two')).toHaveStyle({ color: '#00AA55' });
    expect(screen.getByText('one')).not.toHaveAttribute('style');
  });

  it('shows a caption in a box or plainly, and none when they are off', () => {
    const cues = [{ start_ms: 0, end_ms: 1000, text: 'Hello' }];
    const { rerender } = render(<CaptionLayer captions={{ enabled: true, style: 'BOX', language: 'en', cues }} accent="#00AA55" />);
    expect(screen.getByTestId('caption').style.backgroundColor).not.toBe('');
    rerender(<CaptionLayer captions={{ enabled: true, style: 'PLAIN', language: 'en', cues }} accent="#00AA55" />);
    expect(screen.getByTestId('caption').style.backgroundColor).toBe('');
    rerender(<CaptionLayer captions={{ enabled: false, style: 'PLAIN', language: 'en', cues }} accent="#00AA55" />);
    expect(screen.queryByTestId('caption')).not.toBeInTheDocument();
  });

  it('fades a card in, with its second line when it has one', () => {
    const card = { enabled: true, title: 'Duncit', subtitle: 'How to sign in', duration_ms: 2000 };
    const { rerender } = render(<CardLayer card={card} color="#F82C2E" frames={60} />);
    expect(screen.getByText('Duncit').parentElement).toHaveStyle({ opacity: '0' });
    expect(screen.getByText('How to sign in')).toBeInTheDocument();
    clock.frame = 30;
    rerender(<CardLayer card={{ ...card, subtitle: '' }} color="#F82C2E" frames={60} />);
    expect(screen.getByText('Duncit').parentElement).toHaveStyle({ opacity: '1' });
    expect(screen.queryByText('How to sign in')).not.toBeInTheDocument();
  });

  it('shows the watermark', () => {
    render(<WatermarkLayer label="Duncit" />);
    expect(screen.getByText('Duncit')).toBeInTheDocument();
  });
});

function withCards(on: boolean) {
  const { brand } = timelineOf();
  return timelineOf({ brand: { ...brand, watermark: on, intro: { ...brand.intro, enabled: on }, outro: { ...brand.outro, enabled: on } } });
}

const windows = () => screen.getAllByTestId('window').map((element) => [Number(element.dataset.from), Number(element.dataset.frames)]);

describe('the whole video', () => {
  it('plays the clips one after another, and their sounds', () => {
    at(1500);
    render(<SimulatorVideo timeline={{ ...fullTimeline(), touches: { enabled: true, color: '#F82C2E' } }} recordings={project.recordings} assets={project.assets} />);
    // The content, its two clips, then the voice and the music.
    expect(windows()).toEqual([[0, 180], [0, 120], [120, 60], [15, 90], [0, 180]]);
    expect(screen.getAllByTestId('video')).toHaveLength(2);
    expect(propsOf(screen.getAllByTestId('sound')[0])).toEqual({ src: project.assets[0].url, trimBefore: 0 });
    expect(screen.getAllByTestId('sound')[1]).toHaveAttribute('data-volume', '0.3');
    expect(screen.getByText('Open the app')).toBeInTheDocument();
    expect(screen.getByTestId('clip-c1').closest('[style*="scale(2)"]')).not.toBeNull();
    expect(screen.getByTestId('touch')).toBeInTheDocument();
  });

  it('puts the intro before and the outro after, with the watermark between', () => {
    render(<SimulatorVideo timeline={withCards(true)} recordings={project.recordings} assets={[]} />);
    expect(windows()).toEqual([[0, 60], [60, 180], [0, 120], [120, 60], [240, 60]]);
    expect(screen.getAllByText('Duncit')).toHaveLength(2);
    expect(screen.getByText('Thanks')).toBeInTheDocument();
  });

  it('leaves out a clip or sound whose file is gone, and draws nothing at all when empty', () => {
    const { rerender, container } = render(<SimulatorVideo timeline={timelineOf({ audio: [sound({ asset_id: 'gone' })] })} recordings={[]} assets={[]} />);
    expect(screen.queryByTestId('video')).not.toBeInTheDocument();
    expect(screen.queryByTestId('sound')).not.toBeInTheDocument();
    rerender(<SimulatorVideo {...EMPTY_PROPS} />);
    expect(container.querySelector('section')).toBeNull();
  });
});

describe('what the render worker opens', () => {
  it('is one composition, the size and length of its timeline', () => {
    expect(videoMetadata({ timeline: timelineOf(), recordings: [], assets: [] })).toEqual({ width: 1080, height: 1920, fps: 30, durationInFrames: 180 });
    render(<RemotionRoot />);
    const composition = screen.getByTestId('composition');
    expect(composition).toHaveAttribute('data-id', 'simulator');
    expect(composition).toHaveAttribute('data-size', '1080x1920');
    expect(JSON.parse(composition.dataset.metadata ?? '{}')).toEqual({ width: 1080, height: 1920, fps: 30, durationInFrames: 1 });
  });

  it('is registered as the bundle’s root', async () => {
    await import('../../src/pages/app-web-simulator/composition/remotion');
    expect(clock.registerRoot).toHaveBeenCalledWith(RemotionRoot);
  });
});
