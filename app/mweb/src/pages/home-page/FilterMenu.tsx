import { useState } from 'react';
import { Badge, Box, Tooltip } from '@mui/material';
import TuneRoundedIcon from '@mui/icons-material/TuneRounded';
import RestartAltIcon from '@mui/icons-material/RestartAlt';
import { DuncitButton, DuncitRoundButton } from '@duncit/buttons';
import ResponsiveDialog from '../../components/ResponsiveDialog';
import { useTranslation } from '../../i18n/useTranslation';
import FilterBar from './FilterBar';
import type { DateFilter, PriceFilter, SortBy } from './queries';

interface Props {
  categoryChips: Array<{ id: string; name: string; level?: string | null }>;
  categoryId: string;
  setCategoryId: (v: string) => void;
  priceFilter: PriceFilter;
  setPriceFilter: (v: PriceFilter) => void;
  dateFilter: DateFilter;
  setDateFilter: (v: DateFilter) => void;
  sortBy: SortBy;
  setSortBy: (v: SortBy) => void;
  locationId?: string;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Disabled when there are no clubs/pods to filter. */
  disabled?: boolean;
  /** Forwarded to FilterBar — off where the screen fixes the order itself. */
  showSort?: boolean;
  /** The order the screen opens in: Reset returns to it and it is not counted. */
  defaultSort?: SortBy;
  /** Home's trigger: the bare 48px icon inside the search bar (native twin:
   * HomeFilterButton `inline`). Off = the "Filter" pill. */
  inline?: boolean;
}

/** The inline trigger's count sits in the button's own top-right corner. The
 * hidden (zero) badge keeps MUI's scale-out. Native twin: HomeFilterButton's
 * FilterBadge. */
const INLINE_BADGE_SX = {
  '& .MuiBadge-badge:not(.MuiBadge-invisible)': { top: 0, right: 0, transform: 'none' },
} as const;

/** The inline trigger: just the icon, dimmed while disabled. */
const INLINE_SX = {
  width: 48,
  height: 48,
  minWidth: 48,
  minHeight: 48,
  bgcolor: 'transparent',
  color: 'text.primary',
  '&.Mui-disabled': { bgcolor: 'transparent', color: 'text.primary', opacity: 0.4 },
} as const;

/** The "Filter" pill used on the full pod lists. */
const PILL_SX = {
  border: '1px solid var(--duncit-card-border)',
  bgcolor: 'background.paper',
  color: 'text.primary',
  minHeight: 40,
  px: 1.5,
  fontWeight: 600,
  '&:hover': { bgcolor: 'action.hover' },
} as const;

export default function FilterMenu(props: Readonly<Props>) {
  const { t } = useTranslation();
  const {
    categoryId,
    setCategoryId,
    priceFilter,
    setPriceFilter,
    dateFilter,
    setDateFilter,
    sortBy,
    setSortBy,
    defaultSort = 'DATE_ASC',
  } = props;

  const [internalOpen, setInternalOpen] = useState(false);
  const open = props.open ?? internalOpen;
  const setOpen = (next: boolean) => {
    if (props.onOpenChange) props.onOpenChange(next);
    else setInternalOpen(next);
  };

  const activeCount =
    (categoryId ? 1 : 0) +
    (priceFilter === 'ALL' ? 0 : 1) +
    (dateFilter === 'ALL' ? 0 : 1) +
    (sortBy === defaultSort ? 0 : 1);

  const handleReset = () => {
    setCategoryId('');
    setPriceFilter('ALL');
    setDateFilter('ALL');
    setSortBy(defaultSort);
  };

  const triggerLabel = activeCount
    ? t('mweb.a11y.openFiltersActive', { vars: { count: activeCount } })
    : t('mweb.explore.openFilters');
  const trigger = props.inline ? (
    <Badge badgeContent={activeCount} color="secondary" overlap="circular" sx={INLINE_BADGE_SX}>
      <DuncitRoundButton
        data-testid="home-filter-button"
        onClick={() => setOpen(true)}
        disabled={props.disabled}
        aria-label={triggerLabel}
        sx={INLINE_SX}
      >
        <TuneRoundedIcon />
      </DuncitRoundButton>
    </Badge>
  ) : (
    <DuncitButton
      data-testid="home-filter-button"
      onClick={() => setOpen(true)}
      disabled={props.disabled}
      aria-label={triggerLabel}
      startIcon={
        <Badge badgeContent={activeCount} color="secondary" overlap="circular">
          <TuneRoundedIcon sx={{ fontSize: 18 }} />
        </Badge>
      }
      sx={PILL_SX}
    >
      {t('mweb.home.vibeFilter')}
    </DuncitButton>
  );

  return (
    <>
      <Tooltip title={props.disabled ? '' : t('mweb.home.vibeFilter')}>
        <Box component="span" sx={{ display: 'inline-flex' }}>
          {trigger}
        </Box>
      </Tooltip>

      <ResponsiveDialog
        testId="home-filter-sheet"
        open={open}
        onClose={() => setOpen(false)}
        title={t('mweb.common.filters')}
        sheetMaxHeight="78dvh"
        actions={
          <>
            <DuncitButton
              data-testid="home-filter-reset"
              size="small"
              startIcon={<RestartAltIcon />}
              onClick={handleReset}
              disabled={activeCount === 0}
            >
              {t('mweb.explore.reset')}
            </DuncitButton>
            <DuncitButton
              data-testid="home-filter-done"
              size="small"
              variant="contained"
              onClick={() => setOpen(false)}
            >
              {t('mweb.common.done')}
            </DuncitButton>
          </>
        }
      >
        <Box data-testid="home-filter-sheet">
          <FilterBar {...props} />
        </Box>
      </ResponsiveDialog>
    </>
  );
}
