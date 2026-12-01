import { Box, Stack, Typography } from '@mui/material';
import { SectionCard } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { clock } from '../../shared/format';
import { labelOf, type KeyMap } from '../../shared/labels';
import { LANGUAGE_KEY } from '../../studio/options';
import type { VoiceAsset } from '../queries';

const SOURCE_KEY: KeyMap = {
  NARRATION: 'simulatorStudio.generation.sourceNarration',
  VOICE_NOTE: 'simulatorStudio.generation.sourceVoiceNote',
  UPLOAD: 'simulatorStudio.generation.sourceUpload',
};

/** Every voice of the video, to listen to. */
export default function VoicesSection({ assets }: Readonly<{ assets: readonly VoiceAsset[] }>) {
  const { t } = useTranslation();
  const voices = assets.filter((asset) => asset.kind === 'VOICE');
  return (
    <SectionCard title={t('simulatorStudio.generation.voices')}>
      <Stack spacing={2}>
        {voices.length === 0 && (
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {t('simulatorStudio.generation.noVoices')}
          </Typography>
        )}
        {voices.map((voice) => (
          <Stack key={voice.id} spacing={0.5}>
            <Typography variant="body2">{voice.text || voice.name}</Typography>
            <Typography variant="caption" sx={{ color: 'text.secondary' }}>
              {[labelOf(SOURCE_KEY, voice.source, t), labelOf(LANGUAGE_KEY, voice.language, t), clock(voice.duration_ms)].filter(Boolean).join(' · ')}
            </Typography>
            {/* eslint-disable-next-line jsx-a11y/media-has-caption -- what is spoken is written above the player */}
            <Box
              component="audio"
              controls
              preload="none"
              src={voice.url}
              aria-label={t('simulatorStudio.generation.listen', { vars: { name: voice.name } })}
              sx={{ width: '100%' }}
            />
          </Stack>
        ))}
      </Stack>
    </SectionCard>
  );
}
