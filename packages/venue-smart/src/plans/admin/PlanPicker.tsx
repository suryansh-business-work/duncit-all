import { MenuItem, TextField } from '@mui/material';
import type { VenuePlanKey } from '@duncit/utils';
import { usePlanCopy } from '../copy';

interface Props<K extends VenuePlanKey> {
  plans: readonly K[];
  value: K;
  onChange: (plan: K) => void;
  disabled?: boolean;
}

/** A plan select: Free, Basic, Smart, AI Smart Plus, or the ones a screen offers. */
export default function PlanPicker<K extends VenuePlanKey>({ plans, value, onChange, disabled }: Readonly<Props<K>>) {
  const { t } = usePlanCopy();
  return (
    <TextField
      select
      size="small"
      fullWidth
      label={t('venuePlans.console.chooseLabel')}
      value={value}
      disabled={disabled}
      onChange={(event) => onChange(event.target.value as K)}
    >
      {plans.map((plan) => (
        <MenuItem key={plan} value={plan}>
          {t(`venuePlans.plans.${plan}.name`)}
        </MenuItem>
      ))}
    </TextField>
  );
}
