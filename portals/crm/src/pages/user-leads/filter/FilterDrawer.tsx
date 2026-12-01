import { useId } from 'react';
import { Box, Divider, Drawer, Stack, Typography } from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import { DuncitIconButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/shell';
import type { WaLeadFilter } from '@duncit/utils';
import type { LeadFacets } from '../waLeads.gql';
import FilterPanel from './FilterPanel';

interface Props {
  open: boolean;
  filter: WaLeadFilter | null;
  listId: string;
  facets: LeadFacets | null;
  onClose: () => void;
  onApply: (filter: WaLeadFilter | null) => void;
}

/** The advanced filter in a wide right-hand drawer. Its edits are dropped when it closes without Apply. */
export default function FilterDrawer({ open, filter, listId, facets, onClose, onApply }: Readonly<Props>) {
  const { t } = useTranslation();
  const titleId = useId();
  return (
    <Drawer
      anchor="right"
      open={open}
      onClose={onClose}
      slotProps={{ paper: { 'aria-labelledby': titleId, sx: { width: { xs: '100%', md: 860 } } } }}
    >
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center', px: 2.5, py: 2 }}>
        <Typography id={titleId} variant="h6" component="h2" sx={{ flex: 1 }}>
          {t('crmWaLeads.filter.title')}
        </Typography>
        <DuncitIconButton aria-label={t('shell.common.close')} onClick={onClose}>
          <CloseIcon />
        </DuncitIconButton>
      </Stack>
      <Divider />
      <Box sx={{ px: 2.5, py: 2, overflowY: 'auto' }}>
        <FilterPanel filter={filter} listId={listId} facets={facets} onApply={onApply} />
      </Box>
    </Drawer>
  );
}
