import type { ReactNode } from 'react';
import { Box, Card } from '@mui/material';
import { SectionCard } from '@duncit/ui';

interface FrameProps {
  /** True on a hub page, which already has its own heading: no card round the content. */
  bare: boolean;
  icon: ReactNode;
  title: string;
  children: ReactNode;
}

/** A panel's outer frame: a titled section card, or nothing on a hub page. */
export function PanelFrame({ bare, icon, title, children }: Readonly<FrameProps>) {
  if (bare) return <>{children}</>;
  return (
    <SectionCard icon={icon} title={title}>
      {children}
    </SectionCard>
  );
}

/** One group of content: its own outlined card on a hub page, plain inside a section card. */
export function PanelBlock({ bare, children }: Readonly<{ bare: boolean; children: ReactNode }>) {
  if (!bare) return <Box>{children}</Box>;
  return (
    <Card variant="outlined" sx={{ p: 2, height: '100%' }}>
      {children}
    </Card>
  );
}
