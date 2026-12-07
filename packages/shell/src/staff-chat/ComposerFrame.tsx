import { useState, type ReactNode } from 'react';
import { Box, Typography } from '@mui/material';
import { useTranslation } from '../i18n/useTranslation';

interface Props {
  onAttach: (file: File) => void;
  children: ReactNode;
}

/**
 * The frame around the box you write in: sticky to the bottom of the panel,
 * and it takes a file dropped anywhere on it.
 */
export default function ComposerFrame({ onAttach, children }: Readonly<Props>) {
  const { t } = useTranslation();
  const [dragging, setDragging] = useState(false);

  return (
    <Box
      // The drop target is a mouse shortcut; the attach button in the row below
      // is the same action for everyone else, so this wrapper claims no role.
      role="presentation"
      onDragOver={(event) => {
        event.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(event) => {
        event.preventDefault();
        setDragging(false);
        const file = event.dataTransfer.files?.[0];
        if (file) onAttach(file);
      }}
      sx={{
        p: 1,
        borderTop: 1,
        borderColor: 'divider',
        // Sticky, so a long thread never scrolls the box you type in away.
        // (Sticky is also positioned, which the drop hint below relies on.)
        position: 'sticky',
        bottom: 0,
        bgcolor: 'background.paper',
        outline: dragging ? '2px dashed' : 'none',
        outlineColor: 'primary.main',
        outlineOffset: -4,
      }}
    >
      {dragging && (
        <Typography variant="caption" color="primary" sx={{ position: 'absolute', top: 4, left: 0, right: 0, textAlign: 'center' }}>
          {t('shell.chat.composer.dropToAttach')}
        </Typography>
      )}
      {children}
    </Box>
  );
}
