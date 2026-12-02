import type { ReactNode } from 'react';
import { useLocation } from 'react-router';
import { Box } from '@mui/material';

export interface StudioHubTab {
  /** The page's own route — the same one its sidebar entry opens. */
  to: string;
  label: string;
  /** Rendered only while its route is open — a page not shown fetches nothing. */
  render: () => ReactNode;
}

interface Props {
  /** The region's test id. */
  id: string;
  /** Names the region for screen readers (the sidebar group it belongs to). */
  label: string;
  tabs: readonly StudioHubTab[];
}

/**
 * The pages one studio sidebar group holds (Pods → Your Pods / Auto Pods,
 * Requests → Pod / Change Requests, …), each on its own route.
 *
 * The sidebar is the ONE menu: it lists every page here, so this draws only the
 * page the route names — no tab strip repeating the sidebar. A route that names
 * none of them (an option switched off by its flag, say) opens the first page.
 */
export default function StudioHub({ id, label, tabs }: Readonly<Props>) {
  const { pathname } = useLocation();
  const current = tabs.find((tab) => tab.to === pathname) ?? tabs[0];
  if (!current) return null;
  return (
    <Box component="section" aria-label={label} data-testid={id} sx={{ width: '100%' }}>
      {current.render()}
    </Box>
  );
}
