import { Composition, staticFile } from 'remotion';
import { MarketingVideoComposition } from '../MarketingVideoComposition';
import { EMPTY_CLOUD_PROPS, cloudMetadata, type CloudRenderProps } from './cloudRender';

/** The reel, drawn by the one composition the studio's player and browser export also mount. */
export function CloudReel({ spec, assets }: Readonly<CloudRenderProps>) {
  return <MarketingVideoComposition spec={spec} assets={assets} />;
}

/**
 * The Remotion root a cloud render bundles (scripts/reel-render/render.mjs):
 * one composition, `reel`, sized and timed from the reel handed in as input
 * props, with every downloaded asset read from the bundle's public folder.
 */
export function RemotionRoot() {
  const { spec } = EMPTY_CLOUD_PROPS;
  return (
    <Composition
      id="reel"
      component={CloudReel}
      defaultProps={EMPTY_CLOUD_PROPS}
      width={spec.width}
      height={spec.height}
      fps={spec.fps}
      durationInFrames={1}
      calculateMetadata={({ props }) => cloudMetadata(props, staticFile)}
    />
  );
}
