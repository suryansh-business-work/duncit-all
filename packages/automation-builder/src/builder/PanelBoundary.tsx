import type { ReactNode } from 'react';
import { createLogger } from '@duncit/logs';
import { DuncitErrorBoundary } from '@duncit/ui';

/** `configureLogs` stamps the portal key on every row, so one logger serves every portal that hosts the builder. */
const logger = createLogger('portal');

/**
 * Keeps a crash in the side panel (a step's settings, the test chat, the run
 * history, the bot settings) inside that panel: the canvas and its unsaved
 * work stay up, and the panel offers Retry and Report an Issue. Opening another
 * panel or step clears it.
 */
export default function PanelBoundary({ resetKey, children }: Readonly<{ resetKey: string; children: ReactNode }>) {
  return (
    <DuncitErrorBoundary logger={logger} surface="portal" scope="page" resetKey={resetKey}>
      {children}
    </DuncitErrorBoundary>
  );
}
