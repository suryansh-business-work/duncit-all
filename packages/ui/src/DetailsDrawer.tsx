import { useId, type ReactNode } from 'react';
import { Box, Divider, Drawer, Stack, Typography } from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import { DuncitIconButton } from '@duncit/buttons';

export interface DetailsDrawerProps {
  open: boolean;
  title: string;
  /** A line under the title — the row's own name, say. */
  subtitle?: string;
  /** Accessible name of the close button (the caller's own translated text). */
  closeLabel: string;
  /** `lg` is for a panel that holds a table; a row's details need no more than `md`. */
  size?: 'md' | 'lg';
  onClose: () => void;
  children: ReactNode;
}

const WIDTH = { md: { xs: '100%', sm: 560 }, lg: { xs: '100%', md: 960 } } as const;

/**
 * The right-hand panel a table row opens. A modal drawer, so focus moves into
 * it, Escape closes it and focus returns to the row; the heading names it.
 */
export function DetailsDrawer({ open, title, subtitle, closeLabel, size = 'md', onClose, children }: Readonly<DetailsDrawerProps>) {
  const titleId = useId();
  return (
    <Drawer
      anchor="right"
      open={open}
      onClose={onClose}
      slotProps={{ paper: { 'aria-labelledby': titleId, sx: { width: WIDTH[size] } } }}
    >
      <Stack direction="row" spacing={1} sx={{ alignItems: 'flex-start', px: 2.5, py: 2 }}>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography id={titleId} variant="h6" component="h2" sx={{ wordBreak: 'break-word' }}>
            {title}
          </Typography>
          {subtitle ? (
            <Typography variant="body2" sx={{ color: 'text.secondary', wordBreak: 'break-word' }}>
              {subtitle}
            </Typography>
          ) : null}
        </Box>
        <DuncitIconButton aria-label={closeLabel} onClick={onClose}>
          <CloseIcon />
        </DuncitIconButton>
      </Stack>
      <Divider />
      <Box sx={{ px: 2.5, py: 2, overflowY: 'auto' }}>{children}</Box>
    </Drawer>
  );
}
