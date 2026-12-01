import { Box, Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/shell';
import { usd } from '../../../lib/usd';
import type { TurnDetail } from '../shared/accessTypes';

const seconds = (ms: number) => (ms / 1000).toFixed(1);

function Field({ label, value }: Readonly<{ label: string; value: string }>) {
  if (!value) return null;
  return (
    <Box>
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
        {label}
      </Typography>
      <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
        {value}
      </Typography>
    </Box>
  );
}

/** The question, the answer, and how it was judged, timed and paid for. */
export default function TurnAnswer({ detail }: Readonly<{ detail: TurnDetail }>) {
  const { t } = useTranslation();
  const { turn } = detail;
  const inSeconds = (ms: number) => t('ai.askDuncit.logs.seconds', { vars: { n: seconds(ms) } });
  const confidence = turn.confidence === null ? '' : `${Math.round(turn.confidence * 100)}% `;
  return (
    <Stack sx={{ gap: 1.5 }}>
      <Field label={t('ai.askDuncit.logs.question')} value={turn.question || t('ai.askDuncit.logs.noQuestion')} />
      <Field label={t('ai.askDuncit.logs.answer')} value={detail.answer} />
      <Field label={t('ai.askDuncit.field.error')} value={turn.error_code} />
      <Field label={t('ai.askDuncit.turn.checkReason')} value={detail.eval_reason && `${confidence}${detail.eval_reason}`} />
      <Field label={t('ai.askDuncit.turn.knowledge')} value={detail.knowledge.join(' · ')} />
      <Field label={t('ai.askDuncit.turn.feedback')} value={[turn.feedback_rating, detail.feedback_comment].filter(Boolean).join(' — ')} />
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
        {[
          t('ai.askDuncit.turn.timing', { vars: { total: inSeconds(turn.latency_ms), first: inSeconds(turn.first_token_ms) } }),
          t('ai.askDuncit.turn.tokens', { vars: { prompt: detail.prompt_tokens, completion: detail.completion_tokens, cost: usd(turn.cost_usd) } }),
          turn.model,
          detail.attachments > 0 && t('ai.askDuncit.turn.attachments', { vars: { count: detail.attachments } }),
        ]
          .filter(Boolean)
          .join(' · ')}
      </Typography>
    </Stack>
  );
}
