import type { ReactNode } from 'react';
import { Box, Drawer, Stack, Typography } from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import { useTranslation } from '@duncit/app-settings';
import { DuncitIconButton } from '@duncit/buttons';

interface Props {
  title: string | null;
  onClose: () => void;
  children: ReactNode;
}

/** One row opened beside its table, closed with the button or Escape. Open while it has a title. */
export default function DetailDrawer({ title, onClose, children }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <Drawer anchor="right" open={title !== null} onClose={onClose} slotProps={{ paper: { 'aria-labelledby': 'openwa-detail-title', sx: { width: { xs: '100%', sm: 560 } } } }}>
      <Stack spacing={2} sx={{ p: 2.5 }}>
        <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
          <Typography id="openwa-detail-title" variant="h6" component="h2" sx={{ wordBreak: 'break-word' }}>
            {title}
          </Typography>
          <DuncitIconButton aria-label={t('openwa.close')} onClick={onClose}>
            <CloseIcon />
          </DuncitIconButton>
        </Stack>
        <Box>{children}</Box>
      </Stack>
    </Drawer>
  );
}
