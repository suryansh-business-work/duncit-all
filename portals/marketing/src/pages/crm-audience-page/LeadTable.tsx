import { useMemo } from 'react';
import { useApolloClient } from '@apollo/client/react';
import type { DocumentNode } from '@apollo/client';
import { Typography } from '@mui/material';
import { DuncitTable, useApolloTableFetch, type DuncitTableSelection, type TableQuerySnapshot } from '@duncit/table';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import { useUserData } from '@duncit/user-context';
import { readsLeadContacts } from '../audiences-page/paths';
import { getLeadColumns, getMemberColumns } from './lead-columns';
import type { CrmAudienceLead } from './types';

interface Props {
  query: DocumentNode;
  root: 'crmAudiencePreviewTable' | 'crmAudienceMembersTable';
  variables: Record<string, unknown>;
  /** Changes when the leads do, so the table asks again. */
  version: string;
  /** Tick boxes, for a list whose members can be removed; pass stable values. */
  selection?: DuncitTableSelection<CrmAudienceLead>;
  onQueryChange?: (snapshot: TableQuerySnapshot) => void;
}

const getRowId = (row: CrmAudienceLead) => `${row.lead_type}:${row.id}`;

/** The leads of a CRM audience, previewed or saved. */
export default function LeadTable({ query, root, variables, version, selection, onQueryChange }: Readonly<Props>) {
  const { t } = useTranslation();
  const client = useApolloClient();
  const { user } = useUserData();
  const { formatDateTime } = useDateFormat();
  const fetchRows = useApolloTableFetch<CrmAudienceLead>(client, query, root, { extraVariables: variables }, [version]);
  const columns = useMemo(
    () => (root === 'crmAudienceMembersTable' ? getMemberColumns(t, formatDateTime) : getLeadColumns(t, formatDateTime)),
    [root, t, formatDateTime]
  );
  return (
    <>
      {!readsLeadContacts(user?.roles) && (
        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
          {t('marketing.crmAudience.maskedNote')}
        </Typography>
      )}
      <DuncitTable<CrmAudienceLead>
        ariaLabel={t('marketing.audiences.crmTitle')}
        tableId="marketing-crm-audience-leads"
        columns={columns}
        fetchRows={fetchRows}
        getRowId={getRowId}
        selection={selection}
        onQueryChange={onQueryChange}
        emptyText={t('marketing.crmAudience.tableEmpty')}
        searchPlaceholder={t('marketing.crmAudience.tableSearch')}
        defaultSort={{ field: 'created_at', dir: 'desc' }}
      />
    </>
  );
}
