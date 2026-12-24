import { Alert, Box, Button, CircularProgress } from '@mui/material';
import { TUTORIAL_LANGUAGE_LABEL_KEYS } from '@duncit/utils';
import { useTranslation } from '../i18n/useTranslation';
import LearningCaptionOverlay from './LearningCaptionOverlay';
import LearningControlBar from './LearningControlBar';
import LearningSettingsMenu from './LearningSettingsMenu';
import LearningShortcutsDialog from './LearningShortcutsDialog';
import LearningStatsOverlay from './LearningStatsOverlay';
import LearningTapLayer from './LearningTapLayer';
import LearningToast from './LearningToast';
import LearningUpNext from './LearningUpNext';
import { pictureStyle } from './learningStyle';
import { LearningStageContext } from './learningStage';
import type { LearningPlayerModel } from './useLearningPlayer';

/**
 * The inside of the player's frame: the video, then (in this order, so a press
 * lands on the top-most thing) the tap layer, the subtitle line, the notes, the
 * controls and the menus. The frame itself is the full screen element.
 */
export default function LearningStageView({ m }: Readonly<{ m: LearningPlayerModel }>) {
  const { t } = useTranslation();
  const { video, source, captions, prefs, idle, props } = m;
  const floating = m.mini.mini;
  const wake = idle.wake;
  return (
    <LearningStageContext.Provider value={m.container}>
      <Box
        role="group"
        tabIndex={0}
        aria-label={t('mweb.tutorials.videoLabel', { vars: { title: source.variant.title } })}
        data-testid="learning-player"
        onKeyDown={m.onKeyDown}
        onPointerMove={wake}
        sx={{
          position: 'absolute',
          inset: 0,
          overflow: 'hidden',
          bgcolor: 'common.black',
          '&:focus-visible': { outlineStyle: 'solid', outlineWidth: 2, outlineColor: 'primary.main', outlineOffset: -2 },
        }}
      >
        <Box
          component="video"
          ref={video.ref}
          src={source.source.option.url}
          poster={source.variant.thumbnail_url}
          autoPlay={props.autoPlay}
          playsInline
          preload="metadata"
          style={pictureStyle(m.picture)}
          {...video.handlers}
          sx={{ display: 'block', width: 1, height: 1, objectFit: 'contain', bgcolor: 'common.black' }}
        />
        {!video.failed && (
          <LearningTapLayer
            playing={video.playing}
            onToggle={video.toggle}
            onSeekBy={m.commands.seekBy}
            onFullscreen={m.commands.toggleFullscreen}
            onWake={wake}
          />
        )}
        <LearningCaptionOverlay line={captions.line} captionStyle={prefs.captionStyle} controlsVisible={idle.visible && !floating} compact={floating} />
        {m.panels.stats && !floating && (
          <LearningStatsOverlay
            stats={m.stats}
            position={video.position}
            duration={video.duration}
            speed={prefs.rate}
            volume={prefs.muted ? 0 : prefs.volume}
            quality={source.source.option.original ? t('learning.player.qualityOriginal') : source.source.option.label}
            language={t(TUTORIAL_LANGUAGE_LABEL_KEYS[source.variant.language])}
          />
        )}
        {video.waiting && !video.failed && (
          <Box sx={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', pointerEvents: 'none' }}>
            <CircularProgress color="inherit" aria-label={t('learning.player.buffering')} sx={{ color: 'common.white' }} />
          </Box>
        )}
        {video.failed && (
          <Box sx={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', p: 2 }}>
            <Alert
              severity="error"
              action={
                <Button color="inherit" size="small" onClick={video.toggle}>
                  {t('mweb.tutorials.retry')}
                </Button>
              }
            >
              {t('mweb.tutorials.videoFailed')}
            </Alert>
          </Box>
        )}
        {!floating && <LearningToast message={m.toast.message} onDismiss={m.toast.dismiss} />}
        {m.upNext.open && !floating && (
          <LearningUpNext
            title={props.next?.title}
            thumbnail={props.next?.thumbnail_url}
            autoplay={prefs.autoplayNext}
            onPlayNext={() => props.onNext?.()}
            onCancel={m.upNext.cancel}
            onReplay={() => {
              video.seek(0);
              video.toggle();
            }}
          />
        )}
        {!floating && <LearningControlBar m={m} />}
        <LearningSettingsMenu m={m} />
        <LearningShortcutsDialog open={m.panels.help} onClose={() => m.togglePanel('help')} />
      </Box>
    </LearningStageContext.Provider>
  );
}
