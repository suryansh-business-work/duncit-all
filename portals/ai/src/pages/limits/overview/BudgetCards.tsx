import { Box, Card, CardContent, Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/shell';
import type { Allowance } from '../queries';
import StateChip from '../shared/StateChip';
import UsageBar from '../shared/UsageBar';

interface Props {
  channels: readonly Allowance[];
  onChange: (row: Allowance) => void;
}

/** The channels that carry a budget, and any other somebody used or limited. */
export const shownChannels = (channels: readonly Allowance[]): Allowance[] => channels.filter((row) => row.limit_usd !== null || row.custom || row.calls > 0);

/** The AI budget of mWeb, the native app and the portals, one card each. */
export default function BudgetCards({ channels, onChange }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr', lg: 'repeat(3, 1fr)' } }}>
      {shownChannels(channels).map((row) => (
        <Card key={row.id} variant="outlined" data-testid={`ai-budget-${row.key}`}>
          <CardContent>
            <Stack spacing={1.5}>
              <Stack direction="row" spacing={1} sx={{ justifyContent: 'space-between', alignItems: 'center' }}>
                <Typography variant="subtitle1" component="h2" sx={{ fontWeight: 700 }}>
                  {row.name}
                </Typography>
                <StateChip state={row.state} />
              </Stack>
              <UsageBar row={row} />
              <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                {t('ai.limits.overview.budgetCalls', { count: row.calls })}
              </Typography>
              <DuncitButton size="small" onClick={() => onChange(row)} sx={{ alignSelf: 'flex-start' }} aria-label={t('ai.limits.changeTitle', { vars: { name: row.name } })}>
                {t('ai.limits.change')}
              </DuncitButton>
            </Stack>
          </CardContent>
        </Card>
      ))}
    </Box>
  );
}
