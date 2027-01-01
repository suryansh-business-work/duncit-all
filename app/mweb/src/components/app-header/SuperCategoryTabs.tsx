import { Box, Skeleton } from '@mui/material';
import { useLocation } from 'react-router';
import { APP_SHELL_MAX_WIDTH } from '../../app/appLayout';
import { AIRY } from '../ui-standard';
import SuperCategoryHeading from './SuperCategoryHeading';

/** The pages whose lists the super-category narrows. */
const FILTER_PATHS: ReadonlySet<string> = new Set([
  '/',
  '/explore',
  '/clubs',
  '/chats',
  '/follow',
  '/venues',
]);

const WRAP_SX = {
  width: '100%',
  maxWidth: APP_SHELL_MAX_WIDTH,
  mx: 'auto',
  px: AIRY.gutter,
  pb: 1,
  boxSizing: 'border-box',
} as const;

interface Props {
  loading: boolean;
  superCats: ReadonlyArray<{ id: string; slug: string; name: string }>;
  value: string;
  onChange: (slug: string) => void;
}

/**
 * Super-category switch — "For You" / "For Your Pet" — on every page the choice
 * narrows: the names as big headings, as on Home. Names stay admin-managed.
 * Native twin: components/SuperCategoryTabs.
 */
export default function SuperCategoryTabs({ loading, superCats, value, onChange }: Readonly<Props>) {
  const { pathname } = useLocation();

  if (!FILTER_PATHS.has(pathname)) return null;

  if (loading && superCats.length === 0) {
    return (
      <Box data-testid="super-cat-tabs" sx={WRAP_SX}>
        <Skeleton data-testid="super-cat-tabs-skeleton" variant="rounded" height={48} sx={{ borderRadius: 1 }} />
      </Box>
    );
  }
  if (superCats.length === 0) return null;

  return <SuperCategoryHeading superCats={superCats} value={value} onChange={onChange} />;
}
