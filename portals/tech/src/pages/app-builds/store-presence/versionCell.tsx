import { Chip, Stack, Typography } from '@mui/material';
import type { DuncitColumn } from '@duncit/table';
import type { AppBuildRow } from '../queries';
import type { StoreState } from './storeState';

export type StoreStateLabels = Record<StoreState, string>;

/**
 * The Version column with the build's place on its store beside it, in words:
 * the row colour says the same, and a screen reader hears this.
 */
export function withStoreState(
  columns: DuncitColumn<AppBuildRow>[],
  stateOf: (row: AppBuildRow) => StoreState | null,
  labels: StoreStateLabels
): DuncitColumn<AppBuildRow>[] {
  return columns.map((column) =>
    column.field === 'version'
      ? {
          ...column,
          width: 190,
          cellRenderer: (row: AppBuildRow) => {
            const state = stateOf(row);
            return (
              <Stack direction="row" spacing={1} sx={{ alignItems: 'center', height: '100%' }}>
                <Typography variant="body2" noWrap>
                  {row.version}
                </Typography>
                {state && (
                  <Chip size="small" color={state === 'LIVE' ? 'success' : 'warning'} label={labels[state]} data-testid={`store-state-${state}`} />
                )}
              </Stack>
            );
          },
        }
      : column
  );
}
