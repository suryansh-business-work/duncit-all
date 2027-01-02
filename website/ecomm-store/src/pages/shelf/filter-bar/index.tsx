import { useId, useState } from 'react';
import { Link as RouterLink } from 'react-router';
import { Box, ButtonBase, Drawer, IconButton, Link, Stack, Typography } from '@mui/material';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import TuneRoundedIcon from '@mui/icons-material/TuneRounded';

import { useStoreT } from '../../../i18n';
import { paths } from '../../../lib/paths';
import { STORE_TOKENS as T } from '../../../theme/tokens';
import { filterChipSx } from './chipSx';
import { FilterPanel, type FilterProps } from './FilterPanel';
import { SortSelect } from './SortSelect';

/**
 * The line over the grid: how many there are and the order they are in. On a
 * phone it opens the filters in a sheet; from a tablet up they stand beside the grid.
 */
export function FilterBar({ page, controls, scope }: Readonly<FilterProps>) {
  const { t } = useStoreT();
  const [open, setOpen] = useState(false);
  const sheetId = useId();
  const title = t('ecommStore.filters.title');
  return (
    <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', md: 'minmax(0, 1fr) auto auto' }, alignItems: 'center', gap: '12px', mb: '16px' }}>
      <ButtonBase aria-haspopup="dialog" aria-expanded={open} aria-controls={open ? sheetId : undefined} onClick={() => setOpen(true)} sx={{ ...filterChipSx(false), display: { xs: 'inline-flex', md: 'none' } }}>
        <TuneRoundedIcon fontSize="small" aria-hidden />
        {title}
      </ButtonBase>
      <Box sx={{ order: { md: 3 }, display: 'grid' }}>
        <SortSelect value={controls.filters.sort ?? page?.sort ?? 'RELEVANCE'} onChange={controls.setSort} />
      </Box>
      <Typography aria-live="polite" sx={{ order: { md: 1 }, color: T.subtle }}>
        {t('ecommStore.shelf.results', { count: page?.total ?? 0 })}
      </Typography>
      <Link component={RouterLink} to={paths.howWeOrder} sx={{ order: { md: 2 }, justifySelf: 'end', color: T.subtle, fontSize: '0.875rem' }}>
        {t('ecommStore.ranking.link')}
      </Link>
      <Drawer
        anchor="bottom"
        open={open}
        onClose={() => setOpen(false)}
        slotProps={{ paper: { id: sheetId, role: 'dialog', 'aria-label': title, sx: { maxHeight: '85vh', p: '16px', bgcolor: T.surface, borderRadius: `${T.radius.card}px ${T.radius.card}px 0 0` } } }}
      >
        <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', mb: '12px' }}>
          <Typography variant="h3" component="h2">
            {title}
          </Typography>
          <IconButton aria-label={t('ecommStore.filters.close')} onClick={() => setOpen(false)} sx={{ width: 44, height: 44 }}>
            <CloseRoundedIcon />
          </IconButton>
        </Stack>
        <FilterPanel page={page} controls={controls} scope={scope} />
      </Drawer>
    </Box>
  );
}
