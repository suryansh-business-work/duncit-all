import { spacing } from '@duncit/auth-tokens';

/** Header + search stay put while the grid scrolls under them. */
export const SHOP_STICKY_TOP_SX = {
  position: 'sticky',
  top: 0,
  zIndex: 6,
  bgcolor: 'background.paper',
  pt: 'env(safe-area-inset-top, 0px)',
} as const;

/** The category slider, sort and filter pin under the search (78 header + 56 search). */
export const SHOP_STICKY_TOOLS_SX = {
  position: 'sticky',
  top: 'calc(134px + env(safe-area-inset-top, 0px))',
  zIndex: 5,
  bgcolor: 'background.paper',
} as const;

/** The underlined Pod Shop | Pod Rent switch: ink on the picked one. */
export const SHOP_TABS_SX = {
  minHeight: 44,
  px: `${spacing.screen}px`,
  borderBottom: 1,
  borderColor: 'divider',
  '& .MuiTabs-list, & .MuiTabs-flexContainer': { gap: 3.5 },
  '& .MuiTab-root': {
    minWidth: 0,
    minHeight: 44,
    px: 0,
    pt: 1.5,
    pb: 1.25,
    fontSize: 16,
    fontWeight: 700,
    color: 'text.secondary',
    textTransform: 'none',
  },
  '& .MuiTab-root.Mui-selected': { color: 'text.primary' },
  '& .MuiTabs-indicator': { height: '2.5px', bgcolor: 'text.primary' },
} as const;
