import type { Control } from 'react-hook-form';
import { Alert, Box, Stack } from '@mui/material';
import { RhfSwitch, RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/app-settings';
import WithInfo from '../../../../components/WithInfo';
import type { GstRatesOutput, GstRatesValues } from './gst-rates.types';

interface RateRowProps {
  control: Control<GstRatesValues, unknown, GstRatesOutput>;
  index: number;
  type: string;
  applied: boolean;
}

/** One kind of payment: its switch, its rate and the rule behind them. */
export default function RateRow({ control, index, type, applied }: Readonly<RateRowProps>) {
  const { t } = useTranslation();
  const name = t(`finance.gstSetup.types.${type}.name`);
  return (
    <Box>
      <WithInfo info={t(`finance.gstSetup.types.${type}.info`)} label={t('finance.gstSetup.infoLabel', { vars: { field: name } })}>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
          <Box sx={{ flex: 1 }}>
            <RhfSwitch control={control} name={`types.${index}.enabled`} label={t('finance.gstSetup.rates.switchLabel', { vars: { type: name } })} />
          </Box>
          <Box sx={{ flex: 1 }}>
            <RhfTextField
              control={control}
              name={`types.${index}.rate`}
              label={t('finance.gstSetup.rates.rateLabel', { vars: { type: name } })}
              hint={t(`finance.gstSetup.types.${type}.hint`)}
              slotProps={{ htmlInput: { inputMode: 'decimal' } }}
            />
          </Box>
        </Stack>
      </WithInfo>
      {!applied && <Alert severity="info">{t('finance.gstSetup.rates.notApplied')}</Alert>}
    </Box>
  );
}
