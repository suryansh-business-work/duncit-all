import { useState } from 'react';
import { Alert, Box, Stack, Typography } from '@mui/material';
import { styled } from '@mui/material/styles';
import {
  nextCaptionChoice,
  nextTutorialAudio,
  seekBy,
  stepPlaybackRate,
  TUTORIAL_CAPTION_LABEL_KEYS,
  TUTORIAL_LANGUAGE_LABEL_KEYS,
  TUTORIAL_SEEK_STEP,
  tutorialAudio,
  type CaptionChoice,
  type TutorialLanguageCode,
} from '@duncit/utils';
import { useTranslation } from '../../i18n';
import LearningControls from './LearningControls';
import { learningKeyHandler } from './learning';
import type { PartnerLearning } from './queries';
import { useLearningCaptions } from './useLearningCaptions';
import { useLearningVideo } from './useLearningVideo';

const Video = styled('video')({ display: 'block', width: '100%', aspectRatio: '16 / 9' });

interface Props {
  learning: PartnerLearning;
  /** Start playing on its own — once the partner picked a video or pressed Next. */
  autoPlay: boolean;
  onNext?: () => void;
  onPlay: () => void;
  onTime: (position: number, duration: number) => void;
  onEnded: () => void;
}

/**
 * One Learning: the video with its subtitle line over it, the controls under
 * it, then its title and description. Mount it keyed on the Learning's id.
 */
export default function LearningPlayer({ learning, autoPlay, onNext, onPlay, onTime, onEnded }: Readonly<Props>) {
  const { t, locale } = useTranslation();
  const [language, setLanguage] = useState<TutorialLanguageCode | null>(null);
  const [rate, setRate] = useState(1);
  const [captionChoice, setCaptionChoice] = useState<CaptionChoice | null>(null);
  const audio = tutorialAudio(learning, [language, locale]);
  const video = useLearningVideo({ rate, onPlay, onTime, onEnded });
  const captions = useLearningCaptions(learning.id, video.position, captionChoice);

  const cycleCaptions = () => setCaptionChoice(nextCaptionChoice(captions.available, captions.choice));
  const switchAudio = () => {
    // The other recording follows the same timeline: carry on from this second.
    video.keepPlace();
    setLanguage(nextTutorialAudio(audio));
  };
  const onKeyDown = learningKeyHandler({
    toggle: video.toggle,
    back: () => video.seek(seekBy(video.position, -TUTORIAL_SEEK_STEP, video.duration)),
    forward: () => video.seek(seekBy(video.position, TUTORIAL_SEEK_STEP, video.duration)),
    restart: () => video.seek(0),
    captions: cycleCaptions,
    slower: () => setRate(stepPlaybackRate(rate, -1)),
    faster: () => setRate(stepPlaybackRate(rate, 1)),
  });

  return (
    <Stack spacing={1.5}>
      <Box
        role="toolbar"
        tabIndex={0}
        onKeyDown={onKeyDown}
        aria-label={t('mweb.tutorials.videoLabel', { vars: { title: learning.title } })}
        data-testid="learning-player"
        sx={{
          position: 'relative',
          bgcolor: 'common.black',
          borderRadius: 2,
          overflow: 'hidden',
          '&:focus-visible': { outlineStyle: 'solid', outlineWidth: 2, outlineColor: 'primary.main', outlineOffset: 2 },
        }}
      >
        <Video
          ref={video.ref}
          src={audio.video_url}
          poster={learning.thumbnail_url}
          autoPlay={autoPlay}
          playsInline
          preload="metadata"
          {...video.handlers}
        />
        {captions.line && (
          <Box sx={{ position: 'absolute', insetInline: 0, bottom: (theme) => theme.spacing(2), px: 2, textAlign: 'center', pointerEvents: 'none' }}>
            <Typography
              component="span"
              data-testid="learning-caption"
              sx={{ bgcolor: 'grey.900', color: 'common.white', px: 1, py: 0.5, borderRadius: 1, whiteSpace: 'pre-line' }}
            >
              {captions.line}
            </Typography>
          </Box>
        )}
      </Box>
      {video.failed && <Alert severity="error">{t('mweb.tutorials.videoFailed')}</Alert>}
      <LearningControls
        playing={video.playing}
        position={video.position}
        duration={video.duration}
        onToggle={video.toggle}
        onSeek={video.seek}
        onNext={onNext}
        rate={rate}
        onRate={setRate}
        audio={
          audio.available.length > 1
            ? {
                label: t('mweb.tutorials.audioState', { vars: { language: t(TUTORIAL_LANGUAGE_LABEL_KEYS[audio.language]) } }),
                on: true,
                onSwitch: switchAudio,
              }
            : null
        }
        captions={
          captions.available.length > 0
            ? {
                label: t('mweb.tutorials.captionsState', { vars: { language: t(TUTORIAL_CAPTION_LABEL_KEYS[captions.choice]) } }),
                on: captions.choice !== 'off',
                onSwitch: cycleCaptions,
              }
            : null
        }
      />
      <Typography variant="h6" component="h2">
        {learning.title}
      </Typography>
      {learning.description && (
        <Typography variant="body2" sx={{ color: 'text.secondary', whiteSpace: 'pre-line' }}>
          {learning.description}
        </Typography>
      )}
    </Stack>
  );
}
