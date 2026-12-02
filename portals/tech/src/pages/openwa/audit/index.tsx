import { useRef, useState } from 'react';
import { useQuery } from '@apollo/client/react';
import { Stack } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { DuncitButton } from '@duncit/buttons';
import { PageHeader } from '@duncit/ui';
import { OPENWA_ACCOUNTS } from '../queries';
import AuditFilterForm from './audit-filter.form';
import { AUDIT_FILTER_DEFAULTS, toAuditFilter, type AuditFilterValues } from './audit-filter.types';
import AuditTable from './AuditTable';

/** Tech › OpenWA › Audit log: every gateway call made through Duncit, from the portal or an AI client. */
export default function OpenWaAuditPage() {
  const { t } = useTranslation();
  const accounts = useQuery(OPENWA_ACCOUNTS, { fetchPolicy: 'cache-first' });
  const [filter, setFilter] = useState(() => toAuditFilter(AUDIT_FILTER_DEFAULTS));
  const refetchRef = useRef<(() => void) | null>(null);
  const apply = (values: AuditFilterValues) => setFilter(toAuditFilter(values));
  return (
    <Stack spacing={2.5}>
      <PageHeader
        title={t('openwa.audit.title')}
        subtitle={t('openwa.audit.subtitle')}
        actions={
          <DuncitButton variant="outlined" onClick={() => refetchRef.current?.()}>
            {t('openwa.refresh')}
          </DuncitButton>
        }
      />
      <AuditFilterForm accounts={accounts.data?.openwaAccounts ?? []} onApply={apply} />
      <AuditTable filter={filter} refetchRef={refetchRef} />
    </Stack>
  );
}
