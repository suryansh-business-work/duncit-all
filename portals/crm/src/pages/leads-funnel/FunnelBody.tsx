import { Alert, AlertTitle, Stack } from '@mui/material';
import FilterAltIcon from '@mui/icons-material/FilterAlt';
import type { CrmLeadFunnelInput } from '@duncit/gql-types';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/shell';
import { EmptyState } from '@duncit/ui';
import { parseApiError } from '@duncit/utils';
import type { LeadFunnel } from '../../api/leadStages.gql';
import FunnelContent from './FunnelContent';
import FunnelSkeleton from './FunnelSkeleton';

interface Props {
  funnel: LeadFunnel | undefined;
  loading: boolean;
  error: unknown;
  input: CrmLeadFunnelInput;
  allTypes: boolean;
  onRetry: () => void;
}

/** The funnel's four states: loading, failed (with a retry), no leads, and drawn. */
export default function FunnelBody({ funnel, loading, error, input, allTypes, onRetry }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <Stack spacing={2} aria-busy={loading}>
      {error ? (
        <Alert
          severity="error"
          data-testid="funnel-error"
          action={
            <DuncitButton color="inherit" size="small" onClick={onRetry}>
              {t('crmFunnel.common.retry')}
            </DuncitButton>
          }
        >
          <AlertTitle>{t('crmFunnel.funnel.loadFailed')}</AlertTitle>
          {parseApiError(error)}
        </Alert>
      ) : null}
      {!funnel && loading ? <FunnelSkeleton /> : null}
      {funnel && funnel.totals.leads === 0 ? (
        <EmptyState icon={<FilterAltIcon />} title={t('crmFunnel.funnel.empty')} body={t('crmFunnel.funnel.emptyHint')} data-testid="funnel-empty" />
      ) : null}
      {funnel && funnel.totals.leads > 0 ? <FunnelContent funnel={funnel} input={input} allTypes={allTypes} /> : null}
    </Stack>
  );
}
