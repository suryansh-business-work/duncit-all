import { AbsoluteFill, Html5Audio, Sequence, useCurrentFrame, useVideoConfig } from 'remotion';
import { ClipLayer } from './ClipLayer';
import { BlurLayer, CaptionLayer, CardLayer, ImageLayer, TextLayer, TouchLayer, WatermarkLayer } from './OverlayLayers';
import { contentLength, introLength, placeClips, toFrames, toMs, touchesOf, volumeAt, zoomAt, type Timeline, type VideoAsset, type VideoProps, type VideoRecording } from './timeline';

/** The recordings, and the touches and hidden regions that move with them when the picture zooms. */
function Picture({ timeline, recordings }: Readonly<{ timeline: Timeline; recordings: readonly VideoRecording[] }>) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const zoom = zoomAt(timeline.zooms, toMs(frame, fps));
  const byId = new Map(recordings.map((recording) => [recording.id, recording]));
  return (
    <AbsoluteFill style={{ transform: `scale(${zoom.scale})`, transformOrigin: `${zoom.x * 100}% ${zoom.y * 100}%` }}>
      {placeClips(timeline.clips).map(({ clip, from_ms, length_ms }) => {
        const recording = byId.get(clip.recording_id);
        return recording ? (
          <Sequence key={clip.id} from={toFrames(from_ms, fps)} durationInFrames={Math.max(1, toFrames(length_ms, fps))}>
            <ClipLayer clip={clip} recording={recording} />
          </Sequence>
        ) : null;
      })}
      {timeline.touches.enabled && <TouchLayer touches={touchesOf(timeline, recordings)} color={timeline.touches.color} />}
      <BlurLayer blurs={timeline.blurs} />
    </AbsoluteFill>
  );
}

function Sounds({ timeline, assets }: Readonly<{ timeline: Timeline; assets: readonly VideoAsset[] }>) {
  const { fps } = useVideoConfig();
  const urls = new Map(assets.map((asset) => [asset.id, asset.url]));
  return (
    <>
      {timeline.audio
        .filter((audio) => urls.get(audio.asset_id))
        .map((audio) => (
          <Sequence key={audio.id} from={toFrames(audio.start_ms, fps)} durationInFrames={Math.max(1, toFrames(audio.duration_ms, fps))}>
            <Html5Audio src={String(urls.get(audio.asset_id))} trimBefore={toFrames(audio.offset_ms, fps)} volume={(frame) => volumeAt(audio, toMs(frame, fps))} />
          </Sequence>
        ))}
    </>
  );
}

/**
 * The video, drawn by the one composition the editor's player and the render
 * worker both mount: what is previewed is what is rendered.
 */
export function SimulatorVideo({ timeline, recordings, assets }: Readonly<VideoProps>) {
  const { fps } = useVideoConfig();
  const { intro, outro, color, watermark } = timeline.brand;
  const introFrames = toFrames(introLength(timeline), fps);
  const contentFrames = toFrames(contentLength(timeline), fps);
  const outroFrames = outro.enabled ? toFrames(outro.duration_ms, fps) : 0;
  return (
    <AbsoluteFill style={{ backgroundColor: timeline.background, overflow: 'hidden' }}>
      {introFrames > 0 && (
        <Sequence durationInFrames={introFrames}>
          <CardLayer card={intro} color={color} frames={introFrames} />
        </Sequence>
      )}
      {contentFrames > 0 && (
        <Sequence from={introFrames} durationInFrames={contentFrames}>
          <Picture timeline={timeline} recordings={recordings} />
          <ImageLayer images={timeline.images} assets={assets} />
          <TextLayer texts={timeline.texts} accent={color} />
          <CaptionLayer captions={timeline.captions} accent={color} />
          {watermark && <WatermarkLayer label={intro.title} />}
          <Sounds timeline={timeline} assets={assets} />
        </Sequence>
      )}
      {outroFrames > 0 && (
        <Sequence from={introFrames + contentFrames} durationInFrames={outroFrames}>
          <CardLayer card={outro} color={color} frames={outroFrames} />
        </Sequence>
      )}
    </AbsoluteFill>
  );
}
