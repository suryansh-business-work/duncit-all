import { useState } from 'react';
import { useLazyQuery } from '@apollo/client/react';
import { Alert, List, ListItem, ListItemText, Stack, Typography } from '@mui/material';
import FactCheckIcon from '@mui/icons-material/FactCheck';
import { DuncitButton } from '@duncit/buttons';
import { StatusChip } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { waMoney } from '../helpers';
import { useWaCurrency } from '../useWaCurrency';
import { LEVEL_COLORS, LEVEL_KEYS, PREFLIGHT_CHECK_KEYS, errorText, labelOf } from '../wa-delivery/deliveryHelpers';
import { WHATSAPP_TEST_PREFLIGHT } from '../wa-delivery/queries';
import type { WaTestInput } from './wa-test.types';

interface Props {
  /** The test as it would be sent; the form only offers the check once it is valid. */
  input: WaTestInput;
}

/**
 * Everything a test send would be refused for — campaign not live, template
 * not approved, a bad or opted-out number, a value the template needs — asked
 * before anything is sent or billed. Changing the form clears the answer, so a
 * green result always belongs to what is on screen.
 */
export default function TestPreflight({ input }: Readonly<Props>) {
  const { t } = useTranslation();
  const currency = useWaCurrency();
  const [check, { data, loading, error }] = useLazyQuery(WHATSAPP_TEST_PREFLIGHT, { fetchPolicy: 'network-only' });
  const key = JSON.stringify(input);
  // The form the answer was asked for; once it changes, the answer is stale.
  const [checkedKey, setCheckedKey] = useState('');
  const current = checkedKey === key;

  const result = current ? data?.whatsappTestPreflight : undefined;
  const run = () => {
    setCheckedKey(key);
    check({ variables: { input } }).catch(() => undefined);
  };

  return (
    <Stack spacing={1}>
      <DuncitButton type="button" size="small" startIcon={<FactCheckIcon />} onClick={run} loading={loading} sx={{ alignSelf: 'flex-start' }}>
        {t('waDelivery.preflight.run')}
      </DuncitButton>
      {current && error && <Alert severity="error">{t('waDelivery.preflight.failed', { vars: { message: errorText(error) } })}</Alert>}
      {result && (
        <Stack spacing={1} aria-live="polite">
          <Typography variant="subtitle2" component="h3">
            {t('waDelivery.preflight.title')}
          </Typography>
          <Alert severity={result.ok ? 'success' : 'error'}>{t(result.ok ? 'waDelivery.preflight.ok' : 'waDelivery.preflight.blocked')}</Alert>
          <List dense disablePadding>
            {result.checks.map((entry) => (
              <ListItem key={entry.key} disableGutters divider secondaryAction={<StatusChip status={entry.level} colorMap={LEVEL_COLORS} label={labelOf(t, LEVEL_KEYS, entry.level)} />}>
                <ListItemText primary={labelOf(t, PREFLIGHT_CHECK_KEYS, entry.key)} secondary={entry.detail || undefined} />
              </ListItem>
            ))}
          </List>
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {t('waDelivery.preflight.estimatedCost', { vars: { cost: waMoney(result.estimated_cost, currency) } })}
          </Typography>
        </Stack>
      )}
    </Stack>
  );
}
