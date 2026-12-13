import { Link as RouterLink } from 'react-router';
import { Chip, Link, Stack } from '@mui/material';
import { formatTutorialDuration } from '@duncit/utils';
import { useTutorialTranslation as useTranslation } from '../i18n';
import type { TutorialSettings } from '@duncit/gql-types';

type Translate = ReturnType<typeof useTranslation>['t'];

/** Where a new video is kept, in words. */
function storageLabel(settings: TutorialSettings, t: Translate): string {
  if (settings.video_storage === 'VPS') return t('support.tutorials.rulesStorageVps');
  if (settings.video_storage === 'IMAGEKIT') return t('support.tutorials.rulesStorageImagekit');
  return t('support.tutorials.rulesStorageAuto');
}

interface Props {
  settings: TutorialSettings | null;
  /** Where Learnings › Settings is, in a console that has it. */
  settingsHref?: string;
}

/** The limits a video has to meet, read off Learnings › Settings, so nothing is found out after the upload. */
export default function VideoRulesLine({ settings, settingsHref }: Readonly<Props>) {
  const { t } = useTranslation();
  if (!settings) return null;
  const rules = [
    t('support.tutorials.rulesSize', { vars: { mb: settings.effective_max_video_mb } }),
    settings.allowed_video_formats.join(', ').toUpperCase(),
    t('support.tutorials.rulesLength', {
      vars: {
        min: formatTutorialDuration(settings.min_duration_sec),
        max: formatTutorialDuration(settings.max_duration_sec),
      },
    }),
    ...(settings.require_vertical ? [t('support.tutorials.rulesVertical')] : []),
    storageLabel(settings, t),
  ];
  return (
    <Stack direction="row" useFlexGap spacing={0.75} sx={{ flexWrap: 'wrap', alignItems: 'center' }} data-testid="tutorial-video-rules">
      {rules.map((rule) => (
        <Chip key={rule} size="small" variant="outlined" label={rule} />
      ))}
      {settingsHref && (
        <Link component={RouterLink} to={settingsHref} variant="caption">
          {t('support.tutorials.rulesChange')}
        </Link>
      )}
    </Stack>
  );
}
