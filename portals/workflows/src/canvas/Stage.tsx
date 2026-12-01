import type { ReactNode } from 'react';
import { Paper, type Theme } from '@mui/material';
import { tokens } from '@duncit/theme';
import { FillViewport } from '@duncit/ui';

interface Props {
  fullScreen: boolean;
  testId: string;
  children: ReactNode;
}

/** What lies under the page: the taskbar, the panel's inset and the page's own padding. */
const GUTTER = tokens.size.taskbarHeight + tokens.size.panelInset + 24;

/** The frame a canvas and its panels fill: as tall as the window leaves, or the whole of it. */
export default function Stage({ fullScreen, testId, children }: Readonly<Props>) {
  const frame = fullScreen ? { position: 'fixed' as const, inset: 0, borderRadius: 0, zIndex: (theme: Theme) => theme.zIndex.modal } : { flex: 1, minHeight: 520 };
  return (
    <FillViewport gutter={GUTTER}>
      <Paper variant="outlined" sx={{ display: 'flex', flexDirection: 'column', overflow: 'hidden', ...frame }} data-testid={testId}>
        {children}
      </Paper>
    </FillViewport>
  );
}
