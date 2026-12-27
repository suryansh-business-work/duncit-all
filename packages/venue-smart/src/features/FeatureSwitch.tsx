import { useId } from 'react';
import { Box, Chip, Stack, Switch, Typography } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import type { VenueFeatureRow } from '@duncit/utils';
import { usePlanCopy } from '../plans/copy';

interface Props {
  row: VenueFeatureRow;
  disabled: boolean;
  onChange: (shown: boolean) => void;
}

/** One page of the menu: its name, what it is for, the plan it comes with, and its switch. */
export default function FeatureSwitch({ row, disabled, onChange }: Readonly<Props>) {
  const { t } = useTranslation();
  const plans = usePlanCopy();
  const id = useId();
  const { item, always, shown, plan } = row;
  return (
    <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }} data-testid={`venue-feature-${item.key}`}>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Stack direction="row" sx={{ alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
          <Typography id={`${id}-label`} variant="body1">
            {t(item.labelKey)}
          </Typography>
          {always && <Chip size="small" label={t('studioMenu.features.always')} />}
          {plan && (
            <Chip
              size="small"
              variant="outlined"
              label={t('studioMenu.features.plan', { vars: { plan: plans.t(`venuePlans.plans.${plan}.name`) } })}
            />
          )}
        </Stack>
        <Typography id={`${id}-hint`} variant="body2" sx={{ color: 'text.secondary' }}>
          {t(item.hintKey)}
        </Typography>
      </Box>
      <Switch
        checked={shown}
        disabled={always || disabled}
        onChange={(_event, next) => onChange(next)}
        slotProps={{ input: { role: 'switch', 'aria-labelledby': `${id}-label`, 'aria-describedby': `${id}-hint` } }}
      />
    </Stack>
  );
}
