import { Box, Card, CardContent, Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { EmptyState } from '@duncit/ui';
import type { LeaveBalanceRow } from './queries';

const grid = { display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', lg: 'repeat(4, 1fr)' }, listStyle: 'none', m: 0, p: 0 };
const figures = { display: 'grid', gap: 1, gridTemplateColumns: 'repeat(3, 1fr)', m: 0 };

function Figure({ label, value }: Readonly<{ label: string; value: number }>) {
  return (
    <Box>
      <Typography variant="caption" component="dt" sx={{ color: 'text.secondary' }}>
        {label}
      </Typography>
      <Typography variant="body2" component="dd" sx={{ m: 0, fontWeight: 'fontWeightMedium' }}>
        {value}
      </Typography>
    </Box>
  );
}

/**
 * One card per leave type for this leave year. A paid type leads with what is
 * left; unpaid leave has no balance, so it shows only the days taken.
 */
export default function LeaveBalanceCards({ balances }: Readonly<{ balances: LeaveBalanceRow[] }>) {
  const { t } = useTranslation();
  if (balances.length === 0) {
    return <EmptyState compact title={t('employeeSelf.leave.noBalances')} data-testid="leave-balances-empty" />;
  }
  return (
    <Box component="ul" sx={grid} aria-label={t('employeeSelf.leave.balancesTitle')}>
      {balances.map((balance) => (
        <Card component="li" variant="outlined" key={balance.leave_type.id} data-testid={`leave-balance-${balance.leave_type.id}`}>
          <CardContent>
            <Stack spacing={1}>
              <Typography variant="subtitle2" component="h3">
                {balance.leave_type.name}
              </Typography>
              {typeof balance.available === 'number' ? (
                <>
                  <Typography variant="h5" component="p" sx={{ fontWeight: 'fontWeightBold' }}>
                    {t('employeeSelf.leave.balance.availableValue', { vars: { count: balance.available } })}
                  </Typography>
                  <Box component="dl" sx={figures}>
                    <Figure label={t('employeeSelf.leave.balance.granted')} value={balance.granted} />
                    <Figure label={t('employeeSelf.leave.balance.taken')} value={balance.taken} />
                    <Figure label={t('employeeSelf.leave.balance.pending')} value={balance.pending} />
                  </Box>
                </>
              ) : (
                <>
                  <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                    {t('employeeSelf.leave.balance.unpaid')}
                  </Typography>
                  <Box component="dl" sx={figures}>
                    <Figure label={t('employeeSelf.leave.balance.taken')} value={balance.taken} />
                  </Box>
                </>
              )}
            </Stack>
          </CardContent>
        </Card>
      ))}
    </Box>
  );
}
