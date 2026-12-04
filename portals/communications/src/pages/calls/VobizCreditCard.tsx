import type { ReactNode } from 'react';
import { Link as RouterLink } from 'react-router';
import { useQuery } from '@apollo/client/react';
import { Alert, Button, Card, CardContent, Chip, LinearProgress, Stack, Typography } from '@mui/material';
import AccountBalanceWalletIcon from '@mui/icons-material/AccountBalanceWallet';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';
import { useTranslation } from '@duncit/app-settings';
import { CRM_CALL_PROVIDER_FIELD_KEYS, parseApiError } from '@duncit/utils';
import MetricList from './MetricList';
import { carrierSettingsPath, costText, orDash } from './labels';
import { VOBIZ_ACCOUNT, type VobizAccount } from './queries';

function CreditBody({ account }: Readonly<{ account: VobizAccount }>) {
  const { t } = useTranslation();
  if (!account.configured) {
    const fields = account.missing.map((field) => {
      const key = CRM_CALL_PROVIDER_FIELD_KEYS.VOBIZ[field];
      return key ? t(key) : field;
    });
    return (
      <Alert
        severity="info"
        action={
          <Button component={RouterLink} to={carrierSettingsPath('vobiz')} size="small">
            {t('tech.calls.openSettings')}
          </Button>
        }
      >
        {t('tech.calls.notConfigured')}
        {fields.length > 0 ? (
          <Typography variant="body2">{t('tech.calls.missingFields', { vars: { fields: fields.join(', ') } })}</Typography>
        ) : null}
      </Alert>
    );
  }
  if (account.error) {
    return <Alert severity="warning">{t('tech.calls.readError', { vars: { error: account.error } })}</Alert>;
  }
  const money = (value: number | null | undefined) => costText(value, account.currency);
  return (
    <MetricList
      items={[
        {
          label: t('tech.calls.creditAvailable'),
          value: money(account.available_balance),
          hint: account.low_balance
            ? t('tech.calls.lowBalanceHint', { vars: { threshold: money(account.low_balance_threshold) } })
            : undefined,
        },
        { label: t('tech.calls.creditBalance'), value: money(account.balance) },
        { label: t('tech.calls.creditReserved'), value: money(account.reserved) },
        { label: t('tech.calls.creditPromotional'), value: money(account.promotional_balance) },
        {
          label: t('tech.calls.creditLimit'),
          value: money(account.credit_limit),
          hint: account.postpaid ? t('tech.calls.creditPostpaid') : undefined,
        },
        { label: t('tech.calls.creditRate'), value: money(account.rate_per_minute) },
        {
          label: t('tech.calls.creditBilling'),
          value: t('tech.calls.creditBillingValue', {
            vars: {
              seconds: orDash(account.billing_increment_seconds),
              minimum: orDash(account.minimum_duration_seconds),
            },
          }),
        },
      ]}
    />
  );
}

/**
 * The Vobiz account as Vobiz reports it right now: what calls can still spend,
 * what is reserved, the price tier, and a warning when the credit runs low.
 * Shown on the Calls dashboard and the Vobiz Account page.
 */
export default function VobizCreditCard() {
  const { t } = useTranslation();
  const { data, error } = useQuery(VOBIZ_ACCOUNT, { fetchPolicy: 'cache-and-network' });
  const account = data?.vobizAccount;

  let body: ReactNode = <LinearProgress aria-label={t('tech.calls.creditTitle')} />;
  if (account) body = <CreditBody account={account} />;
  else if (error) body = <Alert severity="error">{parseApiError(error)}</Alert>;

  return (
    <Card sx={{ flex: 1, minWidth: 280 }}>
      <CardContent>
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mb: 1.5 }}>
          <AccountBalanceWalletIcon color="primary" />
          <Typography variant="subtitle1" component="h2" sx={{ fontWeight: 700, flex: 1 }}>
            {t('tech.calls.creditTitle')}
          </Typography>
          {account?.low_balance ? (
            <Chip size="small" color="warning" icon={<WarningAmberIcon />} label={t('tech.calls.lowBalance')} />
          ) : null}
        </Stack>
        {body}
      </CardContent>
    </Card>
  );
}
