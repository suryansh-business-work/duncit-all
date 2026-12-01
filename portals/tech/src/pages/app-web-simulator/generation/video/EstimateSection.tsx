import { Stack, Typography } from '@mui/material';
import { QueryGuard, SectionCard } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import Facts from '../../../security/Facts';
import { clock } from '../../shared/format';
import type { Estimate } from '../queries';

interface Props {
  estimate: Estimate | undefined;
  loading: boolean;
  error: Error | undefined;
}

/** What generating and rendering this video would use. Reading it uses nothing. */
export default function EstimateSection({ estimate, loading, error }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <SectionCard title={t('simulatorStudio.generation.estimate')}>
      <QueryGuard loading={loading && !estimate} error={error} notFound={!estimate} spinnerSx={{ py: 2 }}>
        {estimate && (
          <Stack spacing={2}>
            <Facts
              items={[
                { label: t('simulatorStudio.generation.videoLength'), value: clock(estimate.video_seconds * 1000) },
                { label: t('simulatorStudio.generation.characters'), value: String(estimate.speech_characters) },
                { label: t('simulatorStudio.generation.scriptBy'), value: estimate.script_provider },
                { label: t('simulatorStudio.generation.voiceBy'), value: estimate.speech_provider },
                { label: t('simulatorStudio.generation.renderTime'), value: t('simulatorStudio.generation.minutes', { vars: { count: estimate.render_minutes } }) },
                { label: t('simulatorStudio.generation.output'), value: t('simulatorStudio.generation.megabytes', { vars: { count: estimate.output_mb } }) },
              ]}
            />
            <Typography variant="body2" sx={{ color: 'text.secondary' }}>
              {t('simulatorStudio.generation.nothingYet')}
            </Typography>
          </Stack>
        )}
      </QueryGuard>
    </SectionCard>
  );
}
