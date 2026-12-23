import { Chip } from '@mui/material';
import { alpha, type Theme } from '@mui/material/styles';
import { useTranslation } from '../../i18n/useTranslation';
import { BUCKET_LABEL_KEY, BUCKET_TONE, type StudioPodTone } from './summary';
import type { StudioPod } from './types';

/** The state pill: the bucket's tone on a 12% tint of itself (soft for "past"). */
function stateChipSx(tone: StudioPodTone) {
  if (tone === 'default') {
    return { height: 24, fontWeight: 600, color: 'text.secondary', bgcolor: 'action.hover' };
  }
  const palette: Exclude<StudioPodTone, 'default'> = tone;
  return {
    height: 24,
    fontWeight: 600,
    color: `${palette}.main`,
    bgcolor: (theme: Theme) => alpha(theme.palette[palette].main, 0.12),
  };
}

interface Props {
  pod: Pick<StudioPod, 'bucket' | 'is_test'>;
  stateTestId?: string;
  testEventTestId?: string;
}

/** What stage a pod is at, and whether Duncit marked it as a test event. */
export default function StudioPodChips({ pod, stateTestId, testEventTestId }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <>
      {pod.is_test && (
        <Chip
          data-testid={testEventTestId}
          size="small"
          label={t('mweb.studioPods.testEvent')}
          sx={stateChipSx('default')}
        />
      )}
      <Chip
        data-testid={stateTestId}
        size="small"
        label={t(BUCKET_LABEL_KEY[pod.bucket])}
        sx={stateChipSx(BUCKET_TONE[pod.bucket])}
      />
    </>
  );
}
