import { Stack, Typography } from '@mui/material';
import AddRoundedIcon from '@mui/icons-material/AddRounded';
import RemoveRoundedIcon from '@mui/icons-material/RemoveRounded';

import { CircleButton } from '../../components/CircleButton';
import { useStoreT } from '../../i18n';
import { STORE_TOKENS as T } from '../../theme/tokens';

interface QuantityPillProps {
  value: number;
  min: number;
  max: number;
  onChange: (next: number) => void;
}

const STEP_SX = { width: 46, height: 46 } as const;

/** How many to add: minus, the count and plus in one white pill. */
export function QuantityPill({ value, min, max, onChange }: Readonly<QuantityPillProps>) {
  const { t } = useStoreT();
  return (
    <Stack
      direction="row"
      role="group"
      aria-label={t('ecommStore.qty.label')}
      sx={{ alignItems: 'center', justifyContent: 'space-between', flexShrink: 0, width: { xs: 120, md: 140 }, height: 52, border: 1, borderColor: T.inputBorder, borderRadius: T.radius.pill, bgcolor: T.surface }}
    >
      <CircleButton aria-label={t('ecommStore.qty.less')} disabled={value <= min} onClick={() => onChange(value - 1)} sx={STEP_SX}>
        <RemoveRoundedIcon fontSize="small" />
      </CircleButton>
      <Typography component="output" aria-live="polite" sx={{ fontWeight: 600 }}>
        {value}
      </Typography>
      <CircleButton aria-label={t('ecommStore.qty.more')} disabled={value >= max} onClick={() => onChange(value + 1)} sx={STEP_SX}>
        <AddRoundedIcon fontSize="small" />
      </CircleButton>
    </Stack>
  );
}
