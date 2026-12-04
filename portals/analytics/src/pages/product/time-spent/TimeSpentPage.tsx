import { useMemo } from 'react';
import { useNavigate } from 'react-router';
import { useApolloClient, useQuery } from '@apollo/client/react';
import { Alert, Typography } from '@mui/material';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import { DuncitTable, useApolloTableFetch } from '@duncit/table';
import { Loader } from '@duncit/ui';
import { parseApiError } from '@duncit/utils';
import ProductPage from '../ProductPage';
import { PAGE_COPY } from '../page-copy';
import ProductFilterBar from '../ProductFilterBar';
import { useProductFilter } from '../useProductFilter';
import { PRODUCT_TIME_SPENT, PRODUCT_TIME_SPENT_USERS_TABLE, type ProductTimeSpentUser } from '../queries';
import TimeSpentSummary from './TimeSpentSummary';
import { timeSpentColumns } from './time-spent-columns';

/**
 * Analytics > Product > Time Spent — how long members spend in the Duncit app:
 * the average day and month per member, the trend over the period, how long
 * their days in the app last, and every member ranked by time. A row opens the
 * member's User Analytics, which carries their own daily and monthly time.
 */
export default function TimeSpentPage() {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat({ timeZoneAware: true });
  const navigate = useNavigate();
  const client = useApolloClient();
  const { period, setPeriod, filter } = useProductFilter();
  const { data, loading, error } = useQuery(PRODUCT_TIME_SPENT, { variables: { filter } });
  const summary = data?.productTimeSpent;
  const columns = useMemo(() => timeSpentColumns(t, formatDateTime), [t, formatDateTime]);
  const fetchRows = useApolloTableFetch<ProductTimeSpentUser>(
    client,
    PRODUCT_TIME_SPENT_USERS_TABLE,
    'productTimeSpentUsersTable',
    { extraVariables: { filter } },
    [filter]
  );
  return (
    <ProductPage copy={PAGE_COPY.timeSpent} actions={<ProductFilterBar value={period} onChange={setPeriod} />} testId="product-time-spent">
      {error && (
        <Alert severity="error" data-testid="product-time-spent-error">
          {parseApiError(error)}
        </Alert>
      )}
      {loading && !summary && <Loader variant="page" />}
      {summary && <TimeSpentSummary data={summary} />}
      <Typography variant="subtitle1" component="h2">
        {t('analytics.product.timeSpent.membersTitle')}
      </Typography>
      <DuncitTable
        tableId="analytics-product-time-spent-users"
        columns={columns}
        fetchRows={fetchRows}
        getRowId={(row) => row.user_id}
        onRowClick={(row) => navigate(`/product/users?user=${encodeURIComponent(row.user_id)}`)}
        defaultSort={{ field: 'total_time_ms', dir: 'desc' }}
        emptyText={t('analytics.product.empty')}
        ariaLabel={t('analytics.product.timeSpent.membersTitle')}
      />
    </ProductPage>
  );
}
