import { Link as RouterLink } from 'react-router';
import { Alert, Link, Stack, Typography } from '@mui/material';
import { useDateFormat } from '@duncit/app-settings';
import { useTranslation } from '@duncit/shell';
import { DetailsDrawer, StatusChip } from '@duncit/ui';
import { DECIDE_APPROVAL } from '../../graphql/operations';
import { APPROVAL_STATUS_COLORS, APPROVAL_STATUS_KEYS, RISK_COLORS, RISK_KEYS } from '../../lib/labels';
import type { Approval } from '../../lib/types';
import { useAction } from '../../lib/useAction';
import DataBlock from '../run/DataBlock';
import DecisionForm, { type AnswerInput } from './decision-form';

interface Props {
  approval: Approval;
  onClose: () => void;
  onAnswered: () => void;
}

/** One request: exactly what would run, and the answer. */
export default function ApprovalDrawer({ approval, onClose, onAnswered }: Readonly<Props>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const { act, busy } = useAction();
  const answer = async (input: AnswerInput) => {
    if (await act(DECIDE_APPROVAL, { id: approval.id, input }, { done: t('workflows.approvals.done') })) onAnswered();
  };
  return (
    <DetailsDrawer open title={approval.title} subtitle={approval.workflow_name} closeLabel={t('workflows.common.close')} onClose={onClose}>
      <Stack spacing={2} data-testid="workflow-approval">
        <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap', alignItems: 'center' }}>
          <StatusChip status={approval.status} colorMap={APPROVAL_STATUS_COLORS} label={t(APPROVAL_STATUS_KEYS[approval.status])} />
          {approval.risk ? <StatusChip status={approval.risk} colorMap={RISK_COLORS} variant="outlined" label={t(RISK_KEYS[approval.risk] ?? approval.risk)} /> : null}
          <Typography variant="caption">{`${t('workflows.approvals.colExpires')}: ${formatDateTime(new Date(approval.expires_at))}`}</Typography>
        </Stack>
        {approval.message ? (
          <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
            {approval.message}
          </Typography>
        ) : null}
        {approval.tool ? (
          <Stack spacing={0.5}>
            <Alert severity="info">{t('workflows.approvals.exactly')}</Alert>
            <DataBlock label={approval.tool} json={approval.args_json} />
          </Stack>
        ) : null}
        <Link component={RouterLink} to={`/runs/${approval.run_id}`}>
          {t('workflows.approvals.openRun')}
        </Link>
        {approval.status === 'PENDING' ? (
          <DecisionForm options={approval.options} busy={busy} onSubmit={answer} />
        ) : (
          <Typography variant="body2">{[approval.decided_by_name ? t('workflows.approvals.answered', { vars: { name: approval.decided_by_name } }) : '', approval.note].filter(Boolean).join(': ')}</Typography>
        )}
      </Stack>
    </DetailsDrawer>
  );
}
