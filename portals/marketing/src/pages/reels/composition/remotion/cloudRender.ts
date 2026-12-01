import type { ReelAsset, ReelSpec } from '../../types';
import { FRAME, frameOf } from '../aspect';
import { videoDurationInFrames } from '../timing';

/**
 * What a cloud render is handed (scripts/reel-render/render.mjs): the reel as
 * the studio reads it, and the file each used asset was downloaded to.
 *
 * The runner fetches every asset before the first frame and serves the copies
 * from the bundle's own public folder — the same reason the browser export
 * downloads them first, plus one more: headless Chrome on the runner would
 * otherwise read the media relay cross-origin, and the API host only allows
 * Duncit's own sites.
 */
export interface CloudRenderProps extends Record<string, unknown> {
  spec: ReelSpec;
  assets: readonly ReelAsset[];
  /** Asset id → file name in the bundle's public folder. */
  localFiles: Readonly<Record<string, string>>;
}

/**
 * The props the composition is registered with before the runner hands in a
 * reel: an empty portrait reel with nothing to draw. Never rendered — every
 * render passes its own props and `cloudMetadata` sizes the composition to them.
 */
export const EMPTY_CLOUD_PROPS: CloudRenderProps = {
  spec: {
    ...FRAME.PORTRAIT,
    aspect: 'PORTRAIT',
    // Remotion refuses a composition registered at 0 fps; the reel's own rate replaces this.
    fps: 30,
    background: '',
    scenes: [],
    music: null,
    voiceover: null,
    brand: { watermark_asset_id: '', watermark_corner: 'BOTTOM_RIGHT', watermark_width_pct: 0, primary_color: '', watermark_animation: 'NONE' },
    captions: { style: 'PLAIN' },
    lower_thirds: [],
    end_card: null,
  },
  assets: [],
  localFiles: {},
};

/** Every downloaded asset pointing at its local copy; the rest as they were. */
export function withLocalFiles(
  assets: readonly ReelAsset[],
  localFiles: Readonly<Record<string, string>>,
  toUrl: (file: string) => string
): ReelAsset[] {
  return assets.map((asset) => {
    const file = localFiles[asset.id];
    return file ? { ...asset, url: toUrl(file) } : asset;
  });
}

/** The composition's size, rate and length, read off the spec exactly as the studio's player reads them. */
export function cloudMetadata(props: CloudRenderProps, toUrl: (file: string) => string) {
  const frame = frameOf(props.spec);
  return {
    width: frame.width,
    height: frame.height,
    fps: props.spec.fps,
    durationInFrames: videoDurationInFrames(props.spec),
    props: { ...props, assets: withLocalFiles(props.assets, props.localFiles, toUrl) },
  };
}
