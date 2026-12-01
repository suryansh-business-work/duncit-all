import { Link as RouterLink } from 'react-router';
import { Alert, Chip, Link, Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/shell';
import { DetailsDrawer, StatusChip } from '@duncit/ui';
import { REVIEW_DECISION } from '../../graphql/operations';
import { formatRate } from '../../lib/format';
import { MAKER_KEYS, VERDICT_COLORS, VERDICT_KEYS } from '../../lib/labels';
import type { Decision } from '../../lib/types';
import { useAction } from '../../lib/useAction';
import ReviewForm, { type ReviewValues } from './review-form';

interface Props {
  decision: Decision;
  onClose: () => void;
  onReviewed: () => void;
}

/** One decision: what it could choose, what it chose and why, and whether that was right. */
export default function DecisionDrawer({ decision, onClose, onReviewed }: Readonly<Props>) {
  const { t } = useTranslation();
  const { act, busy } = useAction();
  const review = async (input: ReviewValues) => {
    if (await act(REVIEW_DECISION, { id: decision.id, input }, { done: t('workflows.decisions.saved') })) onReviewed();
  };
  return (
    <DetailsDrawer open title={decision.question} subtitle={decision.workflow_name} closeLabel={t('workflows.common.close')} onClose={onClose}>
      <Stack spacing={2} data-testid="workflow-decision">
        <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
          <StatusChip status={decision.verdict} colorMap={VERDICT_COLORS} label={t(VERDICT_KEYS[decision.verdict])} />
          <Chip size="small" variant="outlined" label={t(MAKER_KEYS[decision.made_by] ?? decision.made_by)} />
          <Chip size="small" variant="outlined" label={`${t('workflows.decisions.colSure')}: ${formatRate(decision.confidence, t)}`} />
          {decision.model ? <Chip size="small" variant="outlined" label={decision.model} /> : null}
        </Stack>
        <Alert severity="info" icon={false}>
          {`${t('workflows.decisions.colChoice')}: ${decision.choice_label || decision.choice}`}
        </Alert>
        {decision.options.length ? <Typography variant="body2">{`${t('workflows.decisions.options')}: ${decision.options.join(', ')}`}</Typography> : null}
        {decision.reasoning ? (
          <Stack spacing={0.5}>
            <Typography variant="overline">{t('workflows.decisions.why')}</Typography>
            <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
              {decision.reasoning}
            </Typography>
          </Stack>
        ) : null}
        <Link component={RouterLink} to={`/runs/${decision.run_id}`}>
          {t('workflows.decisions.openRun')}
        </Link>
        {decision.reviewed_by_name ? <Typography variant="caption">{t('workflows.decisions.reviewedBy', { vars: { name: decision.reviewed_by_name } })}</Typography> : null}
        <ReviewForm decision={decision} busy={busy} onSubmit={review} />
      </Stack>
    </DetailsDrawer>
  );
}
