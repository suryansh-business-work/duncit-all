import { useId, type ReactNode } from 'react';
import { Dialog, DialogContent, DialogTitle, Stack } from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import { DuncitIconButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/app-settings';

interface Props {
  title: string;
  wide?: boolean;
  onClose: () => void;
  children: ReactNode;
}

/** A dialog of the editor, named by its heading. Mounted only while it is open, so what is in it starts fresh. */
export default function EditorDialog({ title, wide = false, onClose, children }: Readonly<Props>) {
  const { t } = useTranslation();
  const titleId = useId();
  return (
    <Dialog open onClose={onClose} fullWidth maxWidth={wide ? 'lg' : 'sm'} aria-labelledby={titleId}>
      <Stack direction="row" sx={{ alignItems: 'center', pr: 1 }}>
        <DialogTitle id={titleId} sx={{ flex: 1 }}>
          {title}
        </DialogTitle>
        <DuncitIconButton aria-label={t('shell.common.close')} onClick={onClose}>
          <CloseIcon />
        </DuncitIconButton>
      </Stack>
      <DialogContent dividers>{children}</DialogContent>
    </Dialog>
  );
}
