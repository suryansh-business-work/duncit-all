import { Chip, Stack } from '@mui/material';
import { formatDateTime, useTranslation } from '@duncit/app-settings';
import Facts from '../../security/Facts';
import { clock, fileSize, pixels } from '../shared/format';
import { labelOf } from '../shared/labels';
import { ASPECT_KEY, PRESET_KEY } from '../studio/options';
import type { RecordingDetail } from './queries';

/** What the file is, beside what the browser really painted: a larger file is not a sharper one. */
export default function RecordingFacts({ recording }: Readonly<{ recording: RecordingDetail }>) {
  const { t } = useTranslation();
  const aspect = labelOf(ASPECT_KEY, recording.aspect, t);
  return (
    <Facts
      items={[
        { label: t('simulatorStudio.recordings.title'), value: recording.title, wide: true },
        { label: t('simulatorStudio.scenarios.application'), value: recording.application_name },
        { label: t('simulatorStudio.run.device'), value: recording.device_name },
        { label: t('simulatorStudio.run.account'), value: recording.account_label },
        { label: t('simulatorStudio.scenarios.owner'), value: recording.owner_name },
        { label: t('simulatorStudio.options.preset'), value: `${labelOf(PRESET_KEY, recording.preset, t)}, ${aspect}` },
        { label: t('simulatorStudio.recordings.native'), value: pixels(recording.native_width, recording.native_height) },
        {
          label: t('simulatorStudio.recordings.size'),
          value: (
            <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
              <span>{pixels(recording.width, recording.height)}</span>
              {recording.upscaled && <Chip size="small" color="warning" variant="outlined" label={t('simulatorStudio.recordings.upscaled')} />}
            </Stack>
          ),
        },
        { label: t('simulatorStudio.options.fps'), value: recording.fps },
        { label: t('simulatorStudio.recordings.length'), value: clock(recording.duration_ms) },
        { label: t('simulatorStudio.recordings.fileSize'), value: fileSize(recording.size_bytes) },
        { label: t('simulatorStudio.recordings.codec'), value: recording.codec },
        { label: t('shell.common.created'), value: formatDateTime(recording.created_at) },
        { label: t('simulatorStudio.recordings.keptUntil'), value: formatDateTime(recording.retention_until) },
        { label: t('simulatorStudio.recordings.shared'), value: recording.shared ? t('shell.common.yes') : t('shell.common.no') },
        { label: t('simulatorStudio.recordings.checksum'), value: recording.checksum_sha256, mono: true, wide: true },
      ]}
    />
  );
}
