import { Chip, Stack } from '@mui/material';
import { useTranslation } from '@duncit/shell';
import { QUICK_FILTERS, type QuickKey } from './leadsView';

interface Props {
  active: readonly QuickKey[];
  /** False while the filter matches any of several groups, which leaves no room for "and also". */
  allowed: boolean;
  onToggle: (key: QuickKey) => void;
}

/** One-tap filters. Each is pressed or not, and together they narrow the table. */
export default function QuickChips({ active, allowed, onToggle }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <Stack
      direction="row"
      spacing={1}
      useFlexGap
      role="group"
      aria-label={t('crmWaLeads.quick.label')}
      title={allowed ? undefined : t('crmWaLeads.quick.off')}
      sx={{ flexWrap: 'wrap' }}
    >
      {QUICK_FILTERS.map((item) => {
        const on = active.includes(item.key);
        return (
          <Chip
            key={item.key}
            size="small"
            label={t(item.labelKey)}
            color={on ? 'primary' : 'default'}
            variant={on ? 'filled' : 'outlined'}
            disabled={!allowed}
            aria-pressed={on}
            onClick={() => onToggle(item.key)}
          />
        );
      })}
    </Stack>
  );
}
