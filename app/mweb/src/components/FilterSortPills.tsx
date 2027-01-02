import type { MouseEvent, ReactNode } from 'react';
import { Badge, Stack } from '@mui/material';
import SortIcon from '@mui/icons-material/SwapVertRounded';
import FilterIcon from '@mui/icons-material/TuneRounded';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '../i18n/useTranslation';

/** Two equal soft pills; min-height pins them against the coarse-pointer rule. */
const PILL_SX = { width: '100%', height: 44, minHeight: 44, borderRadius: 999 } as const;
const SOFT_SX = {
  ...PILL_SX,
  bgcolor: 'var(--duncit-soft)',
  color: 'text.primary',
  '&:hover': { bgcolor: 'var(--duncit-soft)' },
} as const;

interface Props {
  onFilter: (event: MouseEvent<HTMLElement>) => void;
  onSort: (event: MouseEvent<HTMLElement>) => void;
  filterTestId: string;
  sortTestId: string;
  /** Turns the Filter pill green while a filter is applied. */
  filterActive?: boolean;
  /** Applied-filter count, shown as a badge on the Filter pill. */
  filterCount?: number;
  filterLabel?: string;
  sortLabel?: string;
  filterExpanded?: boolean;
  sortExpanded?: boolean;
  /** Sits after the two pills (e.g. the ordering explainer). */
  trailing?: ReactNode;
}

/** The Filter + Sort row under a search field. Native twin:
 * components/FilterSortPills. */
export default function FilterSortPills({
  onFilter,
  onSort,
  filterTestId,
  sortTestId,
  filterActive = false,
  filterCount = 0,
  filterLabel,
  sortLabel,
  filterExpanded,
  sortExpanded,
  trailing,
}: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
      <Badge color="secondary" badgeContent={filterCount} sx={{ flex: 1 }}>
        <DuncitButton
          data-testid={filterTestId}
          variant={filterActive ? 'contained' : 'text'}
          startIcon={<FilterIcon />}
          aria-label={filterLabel}
          aria-expanded={filterExpanded}
          onClick={onFilter}
          sx={filterActive ? PILL_SX : SOFT_SX}
        >
          {t('mweb.common.filter')}
        </DuncitButton>
      </Badge>
      <DuncitButton
        data-testid={sortTestId}
        startIcon={<SortIcon />}
        aria-label={sortLabel}
        aria-expanded={sortExpanded}
        onClick={onSort}
        sx={{ ...SOFT_SX, flex: 1, width: 'auto' }}
      >
        {t('mweb.common.sort')}
      </DuncitButton>
      {trailing}
    </Stack>
  );
}
