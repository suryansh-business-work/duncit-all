import { useNavigate, useParams } from 'react-router';
import { useQuery } from '@apollo/client/react';
import { Alert, CircularProgress, Stack } from '@mui/material';
import ReceiptLongOutlinedIcon from '@mui/icons-material/ReceiptLongOutlined';
import { DuncitButton } from '@duncit/buttons';
import EmptyState from '../../components/EmptyState';
import PageHeader from '../../components/PageHeader';
import { PUBLIC_FINANCE } from '../checkout-page/queries';
import { useTranslation } from '../../i18n/useTranslation';
import CoinTransactionDetails from './CoinTransactionDetails';
import { MY_COIN_TRANSACTIONS, type MyCoinTransactionsData } from './queries';

interface PublicFinanceData {
  publicFinanceSettings?: { currency_symbol?: string | null } | null;
}

/**
 * Duncit Coin → one transaction (/duncit-coin/:txnId). It reads the same ledger
 * the coin page loaded, so a tap from the list opens with no wait; opened from
 * a link, it loads that ledger first. Only rows in the member's own ledger can
 * be found, since the server answers `myCoinTransactions` for the signed-in
 * account alone. Native twin: DuncitCoinTransactionScreen.
 */
export default function CoinTransactionPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { txnId = '' } = useParams();
  const { data, loading, error, refetch } = useQuery<MyCoinTransactionsData>(MY_COIN_TRANSACTIONS, {
    fetchPolicy: 'cache-first',
  });
  const { data: financeData } = useQuery<PublicFinanceData>(PUBLIC_FINANCE, { fetchPolicy: 'cache-first' });
  const txn = data?.myCoinTransactions.find((row) => row.id === txnId);
  const currencySymbol = financeData?.publicFinanceSettings?.currency_symbol ?? '';
  const toCoins = () => navigate('/duncit-coin');
  // A failed reload lands in the query's `error`, rendered below.
  const retry = () => {
    refetch().catch(() => undefined);
  };

  let body;
  if (loading && !data) {
    body = (
      <Stack data-testid="coin-txn-loading" sx={{ alignItems: 'center', py: 3 }}>
        <CircularProgress size={24} aria-label={t('mweb.a11y.loading')} />
      </Stack>
    );
  } else if (error && !data) {
    body = (
      <Stack spacing={1.5} sx={{ alignItems: 'flex-start' }}>
        <Alert data-testid="coin-txn-error" severity="error" sx={{ alignSelf: 'stretch' }}>
          {t('mweb.coin.loadError')}
        </Alert>
        <DuncitButton variant="outlined" size="small" onClick={retry} data-testid="coin-txn-retry">
          {t('mweb.coin.retry')}
        </DuncitButton>
      </Stack>
    );
  } else if (txn) {
    body = <CoinTransactionDetails txn={txn} currencySymbol={currencySymbol} />;
  } else {
    body = (
      <EmptyState
        testId="coin-txn-not-found"
        icon={<ReceiptLongOutlinedIcon />}
        title={t('mweb.coin.notFoundTitle')}
        hint={t('mweb.coin.notFoundBody')}
        actionLabel={t('mweb.coin.backToCoins')}
        onAction={toCoins}
      />
    );
  }

  return (
    <Stack data-testid="coin-txn-page" spacing={2.5} sx={{ py: 0.5 }}>
      <PageHeader testId="coin-txn-header" title={t('mweb.coin.detailTitle')} onBack={toCoins} />
      {body}
    </Stack>
  );
}
