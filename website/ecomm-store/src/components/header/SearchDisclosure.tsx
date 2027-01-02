import { useState } from 'react';
import { Box } from '@mui/material';
import SearchRoundedIcon from '@mui/icons-material/SearchRounded';
import type { SxProps, Theme } from '@mui/material/styles';

import { useStoreT } from '../../i18n';
import { CONTENT_SX } from '../../theme/layout';
import { HeaderAction } from './HeaderAction';
import { SearchForm } from './search-form';

/** The search a narrow header keeps behind a magnifier: the state of the row it opens. */
export function useSearchDisclosure(id: string) {
  const { t } = useStoreT();
  const [open, setOpen] = useState(false);
  const button = (sx?: SxProps<Theme>) => (
    <HeaderAction icon={<SearchRoundedIcon />} aria-label={t('ecommStore.header.openSearch')} aria-expanded={open} onClick={() => setOpen((was) => !was)} sx={sx} />
  );
  const row = (sx?: SxProps<Theme>) =>
    open ? (
      <Box sx={sx}>
        <Box sx={{ ...CONTENT_SX, pb: '12px' }}>
          <SearchForm id={id} autoFocus onDone={() => setOpen(false)} />
        </Box>
      </Box>
    ) : null;
  return { button, row };
}
