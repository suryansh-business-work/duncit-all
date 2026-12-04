import { useEffect, useState } from 'react';
import { Chip, Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { DEFAULT_HOST_POD_FILTERS, type HostPodFilters } from '@duncit/utils';
import ResponsiveDialog from '../../components/ResponsiveDialog';
import { useTranslation } from '../../i18n/useTranslation';

interface Props {
  open: boolean;
  initial: HostPodFilters;
  onApply: (filters: HostPodFilters) => void;
  onClose: () => void;
}

const TYPES: readonly HostPodFilters['type'][] = ['ALL', 'PHYSICAL', 'VIRTUAL'];
const PRICES: readonly HostPodFilters['price'][] = ['ALL', 'PAID', 'FREE'];

/** One single-select group of chips that wrap, 36 high with 8 between them. */
function ChipGroup<T extends string>({
  title,
  options,
  value,
  onChange,
  testIdPrefix,
  labelOf,
}: Readonly<{
  title: string;
  options: readonly T[];
  value: T;
  onChange: (value: T) => void;
  testIdPrefix: string;
  labelOf: (option: T) => string;
}>) {
  return (
    <Stack spacing={1} role="radiogroup" aria-label={title}>
      <Typography sx={{ fontSize: 13, fontWeight: 600, letterSpacing: 0.6, textTransform: 'uppercase', color: 'text.secondary' }}>
        {title}
      </Typography>
      <Stack direction="row" useFlexGap spacing={1} sx={{ flexWrap: 'wrap' }}>
        {options.map((option) => {
          const selected = option === value;
          return (
            <Chip
              key={option}
              role="radio"
              aria-checked={selected}
              data-testid={`${testIdPrefix}-${option}`}
              label={labelOf(option)}
              clickable
              color={selected ? 'primary' : 'default'}
              variant={selected ? 'filled' : 'outlined'}
              onClick={() => onChange(option)}
              sx={{ height: 36 }}
            />
          );
        })}
      </Stack>
    </Stack>
  );
}

/**
 * Your Pods' filters on top of its tabs (the tab is the time): Physical or
 * Virtual, Paid or Free. Apply sends them to the server with the page query,
 * so the rows and the total are both filtered. Native and the Partner app
 * offer the same two.
 */
export default function HostPodFiltersSheet({ open, initial, onApply, onClose }: Readonly<Props>) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState<HostPodFilters>(initial);
  useEffect(() => {
    if (open) setDraft(initial);
  }, [open, initial]);

  return (
    <ResponsiveDialog
      testId="host-pod-filters-sheet"
      open={open}
      onClose={onClose}
      title={<Typography sx={{ fontSize: 17, fontWeight: 600 }}>{t('studioMenu.pods.filters')}</Typography>}
      sheetMaxHeight="80dvh"
      actions={
        <Stack direction="row" spacing={1} sx={{ width: '100%' }}>
          <DuncitButton variant="outlined" color="inherit" onClick={() => setDraft(DEFAULT_HOST_POD_FILTERS)} sx={{ flex: 1 }} data-testid="host-pod-filters-reset">
            {t('studioMenu.pods.reset')}
          </DuncitButton>
          <DuncitButton variant="contained" onClick={() => onApply(draft)} sx={{ flex: 1 }} data-testid="host-pod-filters-apply">
            {t('studioMenu.pods.apply')}
          </DuncitButton>
        </Stack>
      }
    >
      <Stack spacing={2}>
        <ChipGroup
          title={t('studioMenu.pods.filterType')}
          options={TYPES}
          value={draft.type}
          onChange={(type) => setDraft((current) => ({ ...current, type }))}
          testIdPrefix="host-pod-filter-type"
          labelOf={(option) => t(`studioMenu.pods.type${option}`)}
        />
        <ChipGroup
          title={t('studioMenu.pods.filterPrice')}
          options={PRICES}
          value={draft.price}
          onChange={(price) => setDraft((current) => ({ ...current, price }))}
          testIdPrefix="host-pod-filter-price"
          labelOf={(option) => t(`studioMenu.pods.price${option}`)}
        />
      </Stack>
    </ResponsiveDialog>
  );
}
