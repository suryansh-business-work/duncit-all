import { Stack, Typography } from '@mui/material';
import { EM_DASH } from '@duncit/table';
import { StatusChip } from '@duncit/ui';
import type { Translate } from '@duncit/shell';
import { EnumChip } from '../social-accounts-page/monitoring/CommentCells';
import { SENTIMENT_COLORS, SENTIMENT_LABEL } from '../social-accounts-page/copy';
import type { SocialSentiment } from '../social-accounts-page/queries';
import { AUTOMATION_COLORS, REASON_LABEL, automationLabel } from './comment-copy';
import type { SocialCommentAutomation } from './comments.queries';

/** Why, small under a chip and held to two lines; the whole of it on hover. */
function Why({ text, error = false }: Readonly<{ text: string; error?: boolean }>) {
  return (
    <Typography
      variant="caption"
      component="div"
      title={text}
      sx={{ display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden', whiteSpace: 'normal', lineHeight: 1.3, color: error ? 'error.main' : 'text.secondary' }}
    >
      {text}
    </Typography>
  );
}

/** How the AI read it, and why it flagged it when it did. */
export function SentimentCell({ sentiment, reason, t }: Readonly<{ sentiment: SocialSentiment | null; reason: string | null; t: Translate }>) {
  if (!sentiment) return <>{t('marketing.comments.notRead')}</>;
  return (
    <Stack spacing={0.25} sx={{ py: 0.5, minWidth: 0, alignItems: 'flex-start' }}>
      <EnumChip value={sentiment} colors={SENTIMENT_COLORS} labels={SENTIMENT_LABEL} t={t} />
      {reason && <Why text={reason} />}
    </Stack>
  );
}

/** Why the automation acted, or left it alone; for a failure, what the network said. */
export const automationWhy = (automation: SocialCommentAutomation, t: Translate): string =>
  automation.state === 'FAILED' && automation.error ? automation.error : t(REASON_LABEL[automation.reason]);

export function AutomationChip({ automation, t }: Readonly<{ automation: SocialCommentAutomation; t: Translate }>) {
  return <StatusChip status={automation.state} colorMap={AUTOMATION_COLORS} label={t(automationLabel(automation))} />;
}

/** What the automation did with it, and why; the dash when it has not looked. */
export function AutomationCell({ automation, t }: Readonly<{ automation: SocialCommentAutomation | null; t: Translate }>) {
  if (!automation) return <>{EM_DASH}</>;
  return (
    <Stack spacing={0.25} sx={{ py: 0.5, minWidth: 0, alignItems: 'flex-start' }}>
      <AutomationChip automation={automation} t={t} />
      <Why text={automationWhy(automation, t)} error={automation.state === 'FAILED'} />
    </Stack>
  );
}
