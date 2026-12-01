import { describe, expect, it, vi } from 'vitest';
import { render } from '@testing-library/react';
import { EMPTY_CLOUD_PROPS, cloudMetadata, withLocalFiles } from '../../src/pages/reels/composition/remotion/cloudRender';
import { CloudReel, RemotionRoot } from '../../src/pages/reels/composition/remotion/RemotionRoot';
import { reelAsset, reelScene, reelSpec } from '../mocks/reel-apollo-mock';

const remotion = vi.hoisted(() => ({
  registerRoot: vi.fn(),
  staticFile: vi.fn((file: string) => `/public/${file}`),
  Composition: vi.fn(() => null),
}));
const composition = vi.hoisted(() => ({ MarketingVideoComposition: vi.fn(() => null) }));

vi.mock('remotion', () => remotion);
vi.mock('../../src/pages/reels/composition/MarketingVideoComposition', () => composition);

const toUrl = (file: string) => `/public/${file}`;

describe('withLocalFiles', () => {
  it('points every downloaded asset at its copy and leaves the rest as they were', () => {
    const clip = reelAsset({ id: 'a1', url: 'https://server.duncit.com/reels/media/t1' });
    const music = reelAsset({ id: 'm1', kind: 'AUDIO', url: 'https://cdn.jamendo.com/m1.mp3' });
    const mapped = withLocalFiles([clip, music], { a1: 'a1.mp4' }, toUrl);
    expect(mapped[0]).toEqual({ ...clip, url: '/public/a1.mp4' });
    expect(mapped[1]).toBe(music);
  });
});

describe('cloudMetadata', () => {
  it('sizes and times the composition from the reel, as the studio’s player does', () => {
    const spec = reelSpec({ aspect: 'SQUARE', width: 1080, height: 1080, fps: 25, scenes: [reelScene({ duration_ms: 2000 }), reelScene({ id: 's2', duration_ms: 2000 })] });
    const props = { spec, assets: [reelAsset({ id: 'a1' })], localFiles: { a1: 'a1.mp4' } };
    const meta = cloudMetadata(props, toUrl);
    expect(meta).toMatchObject({ width: 1080, height: 1080, fps: 25, durationInFrames: 100 });
    expect(meta.props.assets[0].url).toBe('/public/a1.mp4');
    expect(meta.props.spec).toBe(spec);
  });

  it('keeps an empty reel a one-frame composition', () => {
    expect(cloudMetadata(EMPTY_CLOUD_PROPS, toUrl)).toMatchObject({ width: 1080, height: 1920, fps: 30, durationInFrames: 1 });
  });
});

describe('RemotionRoot', () => {
  it('registers one composition, “reel”, that sizes itself from the reel handed in and reads local copies', () => {
    render(<RemotionRoot />);
    const props = vi.mocked(remotion.Composition).mock.calls[0][0] as unknown as {
      id: string;
      defaultProps: typeof EMPTY_CLOUD_PROPS;
      calculateMetadata: (input: { props: typeof EMPTY_CLOUD_PROPS }) => ReturnType<typeof cloudMetadata>;
      width: number;
      durationInFrames: number;
    };
    expect(props).toMatchObject({ id: 'reel', defaultProps: EMPTY_CLOUD_PROPS, width: 1080, durationInFrames: 1 });
    const handed = { ...EMPTY_CLOUD_PROPS, assets: [reelAsset({ id: 'a1' })], localFiles: { a1: 'a1.mp4' } };
    expect(props.calculateMetadata({ props: handed }).props.assets[0].url).toBe('/public/a1.mp4');
    expect(remotion.staticFile).toHaveBeenCalledWith('a1.mp4');
  });

  it('draws the reel with the studio’s own composition', () => {
    const assets = [reelAsset()];
    render(<CloudReel spec={EMPTY_CLOUD_PROPS.spec} assets={assets} localFiles={{}} />);
    expect(vi.mocked(composition.MarketingVideoComposition).mock.calls[0][0]).toEqual({ spec: EMPTY_CLOUD_PROPS.spec, assets });
  });

  it('is the root the bundle registers', async () => {
    await import('../../src/pages/reels/composition/remotion/index');
    expect(remotion.registerRoot).toHaveBeenCalledWith(RemotionRoot);
  });
});
