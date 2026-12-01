import { useMemo } from 'react';
import { AbsoluteFill, Sequence, useVideoConfig } from 'remotion';
import { EndCardLayer } from './EndCardLayer';
import { LowerThirdLayer } from './LowerThirdLayer';
import { ReelComposition, type ReelCompositionProps } from './ReelComposition';
import { msToFrames, reelDurationInFrames, sceneTimings } from './timing';

/**
 * A finished marketing video: the reel, then what a brand puts on top of it —
 * name strips over the footage and a closing card after it.
 *
 * The player, the browser export and the cloud render all mount this one, so
 * the three draw the same frames. A reel with neither is exactly the reel: its
 * music plays on under the card because the reel's own layer is not cut short.
 */
export function MarketingVideoComposition({ spec, assets }: Readonly<ReelCompositionProps>) {
  const { fps } = useVideoConfig();
  const scenesEnd = useMemo(() => reelDurationInFrames(sceneTimings(spec)), [spec]);
  const card = spec.end_card;
  const logo = card ? assets.find((asset) => asset.id === card.logo_asset_id) : undefined;
  const accent = spec.brand.primary_color;

  return (
    <AbsoluteFill>
      <ReelComposition spec={spec} assets={assets} />
      {spec.lower_thirds.map((strip) => {
        const from = msToFrames(strip.start_ms, fps);
        const frames = Math.max(1, Math.min(msToFrames(strip.duration_ms, fps), scenesEnd - from));
        return (
          <Sequence key={strip.id} layout="none" from={from} durationInFrames={frames}>
            <LowerThirdLayer strip={strip} frames={frames} accent={accent} />
          </Sequence>
        );
      })}
      {card && (
        <Sequence layout="none" from={scenesEnd} durationInFrames={Math.max(1, msToFrames(card.duration_ms, fps))}>
          <EndCardLayer card={card} logo={logo} accent={accent} />
        </Sequence>
      )}
    </AbsoluteFill>
  );
}
