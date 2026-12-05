import { useQuery } from '@apollo/client/react';
import { Alert, AlertTitle, Skeleton, Stack } from '@mui/material';
import type { QueryCrmLeadStagesArgs } from '@duncit/gql-types';
import { DuncitButton } from '@duncit/buttons';
import { fireAndForget, logs } from '@duncit/logs';
import { useTranslation } from '@duncit/shell';
import { parseApiError } from '@duncit/utils';
import type { CrmLeadEntityType } from '../../api/crm.types';
import { LEAD_STAGES, type LeadStage } from '../../api/leadStages.gql';
import { LeadStagesForm } from '../../forms/lead-stages';
import { useLeadStagesActions } from './useLeadStagesActions';

const SKELETON_KEYS = ['first', 'second', 'third'];

/** One lead type's stages: loading, failed with a retry, or the editor. */
export default function LeadStagesEditor({ entityType }: Readonly<{ entityType: CrmLeadEntityType }>) {
  const { t } = useTranslation();
  const { data, loading, error, refetch } = useQuery<{ crmLeadStages: LeadStage[] }, QueryCrmLeadStagesArgs>(LEAD_STAGES, {
    variables: { entity_type: entityType },
  });
  const { save, suggest, saving, failure } = useLeadStagesActions(entityType);
  const stages = data?.crmLeadStages;

  if (error && !stages) {
    return (
      <Alert
        severity="error"
        data-testid="stages-load-error"
        action={
          <DuncitButton color="inherit" size="small" onClick={() => fireAndForget(refetch(), logs.portal.crm, 'LeadStagesSettings', 'retry')}>
            {t('crmFunnel.common.retry')}
          </DuncitButton>
        }
      >
        <AlertTitle>{t('crmFunnel.stages.loadFailed')}</AlertTitle>
        {parseApiError(error)}
      </Alert>
    );
  }
  if (!stages) {
    return (
      <Stack spacing={1.5} role="status" aria-label={t('crmFunnel.stages.loading')} aria-busy={loading} data-testid="stages-loading">
        {SKELETON_KEYS.map((key) => (
          <Skeleton key={key} variant="rounded" height={160} />
        ))}
      </Stack>
    );
  }
  return <LeadStagesForm entityType={entityType} saved={stages} busy={saving} failure={failure} onSave={save} onSuggest={suggest} />;
}
