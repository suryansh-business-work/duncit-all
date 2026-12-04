import { Box, Drawer, Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import type { StudioOptionItem } from '@duncit/utils';
import { useTranslation } from '../../i18n/useTranslation';

interface Props {
  /** The option whose ⓘ was tapped; `null` keeps the sheet closed. */
  item: StudioOptionItem | null;
  onClose: () => void;
}

/**
 * The ⓘ explanation of one Studio option, as a bottom sheet: its title and a
 * sentence or two on what the page is for. The Partner app shows the same
 * text in a popover; native shows it in the same sheet.
 */
export default function StudioInfoSheet({ item, onClose }: Readonly<Props>) {
  const { t } = useTranslation();
  const titleId = 'studio-info-title';
  return (
    <Drawer
      anchor="bottom"
      open={item !== null}
      onClose={onClose}
      slotProps={{ paper: { 'aria-labelledby': titleId, sx: { borderTopLeftRadius: 16, borderTopRightRadius: 16 } } }}
      data-testid="studio-info-sheet"
    >
      {item && (
        <Stack spacing={2} sx={{ p: 2, pb: 3, maxWidth: 760, mx: 'auto', width: '100%' }}>
          <Box aria-hidden sx={{ width: 40, height: 4, borderRadius: 2, bgcolor: 'divider', alignSelf: 'center' }} />
          <Typography id={titleId} component="h2" sx={{ fontSize: 20, fontWeight: 600 }}>
            {t(item.labelKey)}
          </Typography>
          <Typography sx={{ fontSize: 15, color: 'text.secondary' }}>{t(item.infoKey)}</Typography>
          <DuncitButton variant="outlined" onClick={onClose} data-testid="studio-info-close">
            {t('studioMenu.infoClose')}
          </DuncitButton>
        </Stack>
      )}
    </Drawer>
  );
}
