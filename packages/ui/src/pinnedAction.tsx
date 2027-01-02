import { createContext, useContext, type ComponentType, type ReactNode } from 'react';
import { Stack } from '@mui/material';

/** The floating bar a host draws its pinned actions on. */
export type PinnedActionBar = ComponentType<Readonly<{ children: ReactNode; testId: string }>>;

const PinnedBarContext = createContext<PinnedActionBar | null>(null);

/** Buttons fill the bar, whatever they do in the page; an alert keeps its own width above them. */
const FILL_SX = { flex: 1, minWidth: 0, '& .MuiButton-root': { flexGrow: 1, alignSelf: 'stretch' } } as const;

/** A page whose main action stays pinned: it names the bar, the shared form keeps the button. */
export function PinnedActionProvider({ bar, children }: Readonly<{ bar: PinnedActionBar; children: ReactNode }>) {
  return <PinnedBarContext.Provider value={bar}>{children}</PinnedBarContext.Provider>;
}

/** Whether a host above pins main actions, so a shared form can gather them on its one bar. */
export function useHasPinnedBar(): boolean {
  return useContext(PinnedBarContext) !== null;
}

/** A screen's main action: on the host's pinned bar, or in place where no host pins (the portals). */
export function PinnedAction({ children, testId }: Readonly<{ children: ReactNode; testId: string }>) {
  const Bar = useContext(PinnedBarContext);
  if (!Bar) return <>{children}</>;
  return (
    <Bar testId={testId}>
      <Stack spacing={1} sx={FILL_SX}>
        {children}
      </Stack>
    </Bar>
  );
}
