import { useState, type MouseEvent } from 'react';
import { useMutation, useQuery } from '@apollo/client/react';
import { Alert, Menu, MenuItem, Stack, Typography } from '@mui/material';
import ArrowDropDownIcon from '@mui/icons-material/ArrowDropDown';
import type { MutationSetCrmLeadStatusArgs, QueryCrmLeadStatusArgs } from '@duncit/gql-types';
import { DuncitButton } from '@duncit/buttons';
import { ConfirmDialog } from '@duncit/dialogs';
import { fireAndForget, logs } from '@duncit/logs';
import { useTranslation } from '@duncit/shell';
import type { CrmLeadEntityType } from '../../api/crm.types';
import { LEAD_STATUS, SET_LEAD_STATUS, type LeadStatusState } from '../../api/leadStages.gql';
import { StatusChip } from '../StatusChips';

interface Props {
  entity: CrmLeadEntityType;
  leadId: string;
  status: string;
}

/**
 * A lead page's status chip with "Change stage" beside it: pick a later stage,
 * confirm, and only the status is saved — no need to open (and pass) the whole
 * edit form. The Duncit CRM app's lead page does the same.
 */
export default function LeadStageControl({ entity, leadId, status }: Readonly<Props>) {
  const { t } = useTranslation();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  // '' while nothing is waiting to be confirmed (a stage name is never empty).
  const [next, setNext] = useState('');
  const variables = { entity_type: entity, id: leadId } as QueryCrmLeadStatusArgs;
  const { data, loading, error, refetch } = useQuery<{ crmLeadStatus: LeadStatusState }, QueryCrmLeadStatusArgs>(LEAD_STATUS, {
    variables,
    skip: !anchor,
    fetchPolicy: 'cache-and-network',
  });
  const [move, moving] = useMutation<{ setCrmLeadStatus: LeadStatusState }, MutationSetCrmLeadStatusArgs>(SET_LEAD_STATUS);
  const stages = data?.crmLeadStatus.stages ?? [];

  const open = (event: MouseEvent<HTMLElement>) => setAnchor(event.currentTarget);
  const pick = (name: string) => {
    moving.reset();
    setAnchor(null);
    setNext(name);
  };
  const confirm = async (stage: string) => {
    try {
      // The open lead page is read again, so its cards and tabs show the new stage.
      await move({
        variables: { ...variables, lead_status: stage } as MutationSetCrmLeadStatusArgs,
        refetchQueries: 'active',
        awaitRefetchQueries: true,
      });
      setNext('');
    } catch (error_) {
      // The dialog stays open and shows why, so the move can be tried again.
      logs.portal.crm.error('LeadStageControl', 'setCrmLeadStatus', { error: error_, entity });
    }
  };

  return (
    <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center' }}>
      <StatusChip value={status} />
      <DuncitButton size="small" endIcon={<ArrowDropDownIcon />} onClick={open} aria-haspopup="menu" data-testid="lead-stage-change">
        {t('crm.leadDetail.changeStage')}
      </DuncitButton>
      <Menu anchorEl={anchor} open={!!anchor} onClose={() => setAnchor(null)}>
        {loading && !data && <MenuItem disabled>{t('crm.leadDetail.stagesLoading')}</MenuItem>}
        {error && !data && <MenuItem onClick={() => fireAndForget(refetch(), logs.portal.crm, 'LeadStageControl', 'refetch')}>{t('crm.leadDetail.stagesFailed')}</MenuItem>}
        {stages.map((stage) => (
          <MenuItem key={stage.name} selected={stage.name === status} disabled={!stage.allowed || stage.name === status} onClick={() => pick(stage.name)}>
            {stage.name}
          </MenuItem>
        ))}
      </Menu>
      <ConfirmDialog
        open={next !== ''}
        title={t('crm.leadDetail.moveTitle', { vars: { stage: next } })}
        message={
          <Stack spacing={1.5}>
            <Typography variant="body2">{t('crm.leadDetail.moveMessage', { vars: { current: status } })}</Typography>
            {moving.error && (
              <Alert severity="error">
                {t('crm.leadDetail.moveFailed')} {moving.error.message}
              </Alert>
            )}
          </Stack>
        }
        confirmLabel={t('crm.leadDetail.moveConfirm')}
        busy={moving.loading}
        onConfirm={() => fireAndForget(confirm(next), logs.portal.crm, 'LeadStageControl', 'confirm')}
        onClose={() => setNext('')}
      />
    </Stack>
  );
}
