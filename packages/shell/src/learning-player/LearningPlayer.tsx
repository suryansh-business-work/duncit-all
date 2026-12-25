import { Box, Stack, Typography } from '@mui/material';
import LearningChapters from './LearningChapters';
import LearningDownloadMenu from './LearningDownloadMenu';
import LearningMiniPlayerHost from './LearningMiniPlayerHost';
import LearningPreload from './LearningPreload';
import LearningShareMenu from './LearningShareMenu';
import LearningStageView from './LearningStageView';
import LearningTranscriptPanel from './LearningTranscriptPanel';
import { transcriptCues } from './learningTranscript';
import { useLearningPlayer, type LearningPlayerProps } from './useLearningPlayer';

export type { LearningPlayerProps };

/**
 * One Learning: the video with its controls, menus and floating mini player,
 * then its title, description and Share / Download (the page's own when it gives
 * `details`), then the transcript when it is open and the chapters. Mount it
 * keyed on the Learning's id.
 */
export default function LearningPlayer(props: Readonly<LearningPlayerProps>) {
  const { chaptersLabel, showActions = true, showDetails = true, titleExtra, listSlug } = props;
  const m = useLearningPlayer(props);
  const { video, source, mini } = m;
  const chapters = source.variant.chapters;
  return (
    <Stack spacing={1.5}>
      <LearningMiniPlayerHost
        placeRef={m.placeRef}
        frameRef={m.frameRef}
        mini={mini.mini}
        playing={video.playing}
        onToggle={video.toggle}
        onClose={() => {
          video.pause();
          mini.dismiss();
        }}
        onBack={mini.backToPlayer}
        theater={m.theater}
      >
        <LearningStageView m={m} />
      </LearningMiniPlayerHost>
      {props.details}
      {showDetails && (
        <Stack spacing={1} component="section" aria-labelledby={`learning-title-${source.variant.id}`}>
          <Typography id={`learning-title-${source.variant.id}`} variant="h6" component="h2">
            {source.variant.title}
          </Typography>
          {titleExtra}
          {showActions && (
            <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
              <LearningShareMenu tutorialId={source.variant.id} title={source.variant.title} getPosition={() => video.ref.current?.currentTime ?? 0} listSlug={listSlug} />
              <LearningDownloadMenu tutorialId={source.variant.id} title={source.variant.title} options={source.sources} tracks={m.captions.tracks} />
            </Stack>
          )}
          {props.learning.description && (
            <Typography variant="body2" sx={{ color: 'text.secondary', whiteSpace: 'pre-line' }}>
              {props.learning.description}
            </Typography>
          )}
        </Stack>
      )}
      {m.panels.transcript && (
        <Box>
          <LearningTranscriptPanel cues={transcriptCues(m.captions.tracks, m.captions.cues, source.variant.language)} position={video.position} onSeek={video.seek} />
        </Box>
      )}
      {chaptersLabel && chapters.length > 0 && <LearningChapters label={chaptersLabel} chapters={chapters} position={video.position} onSeek={video.seek} />}
      {(video.playing || video.position > 0) && <LearningPreload url={source.alternate} eager />}
    </Stack>
  );
}
