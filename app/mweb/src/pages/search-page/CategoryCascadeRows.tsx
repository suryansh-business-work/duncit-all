import { useState } from 'react';
import { Box, ButtonBase, Chip, Divider, Stack, Typography } from '@mui/material';
import ChevronRightRoundedIcon from '@mui/icons-material/ChevronRightRounded';
import ExpandMoreRoundedIcon from '@mui/icons-material/ExpandMoreRounded';
import { cascadeRows, type CascadeLevel, type CascadeRow } from '@duncit/utils';
import { renderSuperCategoryMark } from '../../components/app-header/superCategoryIcon';
import { useTranslation } from '../../i18n/useTranslation';
import type { SearchCategory } from './useSearchDiscovery';

/** Pill chips in an open row: soft at rest, filled when chosen. */
const CHIP_SX = { height: 36, minHeight: 36, fontWeight: 600, px: 0.5 } as const;

interface OptionsProps {
  row: CascadeRow<SearchCategory>;
  onSelect: (categoryId: string) => void;
}

/** What an open row offers: "All" and each option, or why there are none yet. */
function RowOptions({ row, onSelect }: Readonly<OptionsProps>) {
  const { t } = useTranslation();
  if (row.hintKey) {
    return (
      <Typography data-testid="search-filter-sheet-hint" variant="body2" sx={{ color: 'text.secondary', pb: 1.5 }}>
        {t(row.hintKey)}
      </Typography>
    );
  }
  const options = [{ id: '', name: t('mweb.common.all'), icon: null }, ...row.options];
  return (
    <Stack direction="row" useFlexGap sx={{ flexWrap: 'wrap', gap: 1, pb: 1.5 }}>
      {options.map((option) => {
        const chosen = option.id === row.value;
        return (
          <Chip
            key={option.id || 'all'}
            data-testid={`search-filter-sheet-chip-${option.id || 'all'}`}
            icon={renderSuperCategoryMark(option.icon) ?? undefined}
            label={option.name}
            color={chosen ? 'primary' : 'default'}
            aria-pressed={chosen}
            onClick={() => onSelect(option.id || row.allId)}
            sx={CHIP_SX}
          />
        );
      })}
    </Stack>
  );
}

interface Props {
  categories: SearchCategory[];
  categoryId: string;
  onSelect: (categoryId: string) => void;
}

/** Super Category / Category / Sub Category rows, one open at a time.
 * Native twin: components/search/CategoryCascadeRows. */
export default function CategoryCascadeRows({ categories, categoryId, onSelect }: Readonly<Props>) {
  const { t } = useTranslation();
  const [openLevel, setOpenLevel] = useState<CascadeLevel | null>(null);
  return (
    <Box>
      {cascadeRows(categories, categoryId).map((row, index) => {
        const open = openLevel === row.level;
        const Chevron = open ? ExpandMoreRoundedIcon : ChevronRightRoundedIcon;
        return (
          <Box key={row.level}>
            {index > 0 && <Divider />}
            <ButtonBase
              data-testid={`search-filter-sheet-row-${row.level.toLowerCase()}`}
              aria-expanded={open}
              onClick={() => setOpenLevel(open ? null : row.level)}
              sx={{ width: '100%', minHeight: 56, justifyContent: 'space-between', textAlign: 'left', gap: 1 }}
            >
              <Box sx={{ minWidth: 0 }}>
                <Typography sx={{ fontSize: '0.9375rem', fontWeight: 600 }}>{t(row.labelKey)}</Typography>
                {row.selectedName && (
                  <Typography noWrap variant="caption" sx={{ color: 'text.secondary' }}>
                    {row.selectedName}
                  </Typography>
                )}
              </Box>
              <Chevron aria-hidden sx={{ color: 'text.secondary' }} />
            </ButtonBase>
            {open && <RowOptions row={row} onSelect={onSelect} />}
          </Box>
        );
      })}
    </Box>
  );
}
