import { Card, CardContent, Stack, Typography } from '@mui/material';
import SpeedIcon from '@mui/icons-material/Speed';
import { useTranslation } from '@duncit/app-settings';
import MetricList from '../MetricList';
import { msText } from '../labels';
import type { CrmAiLatencyStats } from '../queries';

/**
 * How fast the real-time AI agent answers: each stage of a turn, from the lead
 * stopping to the agent's first sound, averaged over the period.
 */
export default function AiLatencyCard({ latency }: Readonly<{ latency: CrmAiLatencyStats }>) {
  const { t } = useTranslation();
  return (
    <Card sx={{ flex: 1, minWidth: 280 }}>
      <CardContent>
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mb: 1.5 }}>
          <SpeedIcon color="primary" />
          <Typography variant="subtitle1" component="h2" sx={{ fontWeight: 700 }}>
            {t('tech.calls.latencyTitle')}
          </Typography>
        </Stack>
        {latency.turns > 0 ? (
          <Stack spacing={1.5}>
            <Typography variant="caption" sx={{ color: 'text.secondary' }}>
              {t('tech.calls.latencyTurns', { vars: { turns: latency.turns.toLocaleString() } })}
            </Typography>
            <MetricList
              items={[
                { label: t('tech.calls.latencyStt'), value: msText(t, latency.avg_stt_ms) },
                { label: t('tech.calls.latencyModel'), value: msText(t, latency.avg_llm_first_token_ms) },
                { label: t('tech.calls.latencyVoice'), value: msText(t, latency.avg_tts_first_audio_ms) },
                { label: t('tech.calls.latencyTotal'), value: msText(t, latency.avg_total_ms) },
                { label: t('tech.calls.latencyP95'), value: msText(t, latency.p95_total_ms) },
              ]}
            />
          </Stack>
        ) : (
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {t('tech.calls.noLatency')}
          </Typography>
        )}
      </CardContent>
    </Card>
  );
}
