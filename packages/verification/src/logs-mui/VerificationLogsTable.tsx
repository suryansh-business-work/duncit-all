import { useMemo } from 'react';
import { useApolloClient } from '@apollo/client/react';
import { DuncitTable, useApolloTableFetch } from '@duncit/table';
import { useDateFormat } from '@duncit/app-settings';

import type { VerificationLogRow } from '../logs';
import { useTranslation } from '../mui/i18n';
import { VERIFICATION_LOGS_TABLE } from './queries';
import { verificationLogColumns } from './logColumns';

interface Props {
  /** One person's trail (admin user details, a CRM lead); leave out for everyone's. */
  userId?: string | null;
  tableId: string;
}

const rowId = (row: VerificationLogRow) => row.id;

/**
 * The verification trail — every vendor call, ₹1 bank check, admin verdict and
 * settings change, newest first. Onboarding › Verification › Logs shows
 * everyone's; the admin user page shows one person's. Server-side paging,
 * search, sort and filters over verificationLogsTable.
 */
export default function VerificationLogsTable({ userId = null, tableId }: Readonly<Props>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const client = useApolloClient();
  const fetchRows = useApolloTableFetch<VerificationLogRow>(
    client,
    VERIFICATION_LOGS_TABLE,
    'verificationLogsTable',
    { extraVariables: { user_id: userId } },
    [userId],
  );
  const columns = useMemo(
    () => verificationLogColumns({ t, formatDateTime, forOnePerson: Boolean(userId) }),
    [t, formatDateTime, userId],
  );

  return (
    <DuncitTable<VerificationLogRow>
      tableId={tableId}
      columns={columns}
      fetchRows={fetchRows}
      getRowId={rowId}
      emptyText={t('verification.logs.empty')}
      searchPlaceholder={t('verification.logs.search')}
    />
  );
}
