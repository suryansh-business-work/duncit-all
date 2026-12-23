import type { ReactNode } from 'react';
import { TableAiSearchProvider } from './TableAiSearchProvider';
import { TableChangeLogsProvider } from './TableChangeLogsProvider';

export interface TableToolsProviderProps {
  /** No signed-in person, no tools — a grid then shows no change log and no AI search. */
  enabled: boolean;
  /** Also show who-by email and roles, surface, address and browser in the change log. */
  detailed: boolean;
  children: ReactNode;
}

/** What the console gives every grid beyond rows: its change log and the AI option of its search box. */
export function TableToolsProvider({ enabled, detailed, children }: Readonly<TableToolsProviderProps>) {
  return (
    <TableChangeLogsProvider enabled={enabled} detailed={detailed}>
      <TableAiSearchProvider enabled={enabled}>{children}</TableAiSearchProvider>
    </TableChangeLogsProvider>
  );
}
