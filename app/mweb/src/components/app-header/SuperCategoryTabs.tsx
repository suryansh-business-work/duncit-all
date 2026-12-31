import { Box, ButtonBase, Skeleton, Typography } from '@mui/material';
import { useLocation } from 'react-router';
import { APP_SHELL_MAX_WIDTH } from '../../app/appLayout';
import GroupsRoundedIcon from '@mui/icons-material/GroupsRounded';
import PetsRoundedIcon from '@mui/icons-material/PetsRounded';
import SuperCategoryHeading from './SuperCategoryHeading';
import { renderSuperCategoryMark } from './superCategoryIcon';

/** The glyph when the admin set no icon: a paw for a pet category, people otherwise (native's fallbackGlyph). */
const fallbackMark = (slug: string) =>
  slug.includes('pet') ? <PetsRoundedIcon sx={{ fontSize: 22 }} /> : <GroupsRoundedIcon sx={{ fontSize: 22 }} />;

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
  px: 2,
  pb: 1.5,
  boxSizing: 'border-box',
} as const;

const TRACK_SX = {
  display: 'flex',
  gap: 0.5,
  p: 0.5,
  height: 44,
  boxSizing: 'border-box',
  borderRadius: 999,
  bgcolor: 'background.paper',
  border: '1px solid var(--duncit-card-border)',
} as const;

/** One super category as the header query returns it. */
interface SuperCategoryTab {
  id: string;
  slug: string;
  name: string;
  icon?: string | null;
}

interface Props {
  loading: boolean;
  superCats: ReadonlyArray<SuperCategoryTab>;
  value: string;
  onChange: (slug: string) => void;
  /** Home: the names alone, big, as the page's heading. */
  large?: boolean;
}

/**
 * Super-category switch — "For You" / "For Your Pet" — as a segmented pill:
 * a surface track with one equal segment per super category, the selected one
 * filled green. Same value/onChange contract as before; names and icons stay
 * admin-managed. Native twin: components/SuperCategoryTabs.
 */
export default function SuperCategoryTabs({ loading, superCats, value, onChange, large = false }: Readonly<Props>) {
  const { pathname } = useLocation();

  if (!FILTER_PATHS.has(pathname)) return null;

  if (loading && superCats.length === 0) {
    return (
      <Box data-testid="super-cat-tabs" sx={WRAP_SX}>
        <Skeleton data-testid="super-cat-tabs-skeleton" variant="rounded" height={44} sx={{ borderRadius: 999 }} />
      </Box>
    );
  }
  if (superCats.length === 0) return null;
  if (large) return <SuperCategoryHeading superCats={superCats} value={value} onChange={onChange} />;

  return (
    <Box data-testid="super-cat-tabs" sx={WRAP_SX}>
      <Box sx={TRACK_SX}>
        {superCats.map((c) => {
          const selected = c.slug === value;
          const tabTestId = `super-cat-${c.slug}`;
          return (
            <ButtonBase
              key={c.id}
              data-testid={tabTestId}
              aria-label={c.name}
              aria-pressed={selected}
              onClick={() => onChange(c.slug)}
              sx={{
                flex: 1,
                minWidth: 0,
                height: '100%',
                minHeight: 0,
                gap: 1.25,
                px: 1.5,
                borderRadius: 999,
                color: selected ? 'primary.contrastText' : 'text.primary',
                bgcolor: selected ? 'primary.main' : 'transparent',
                transition: 'background-color 180ms ease, color 180ms ease',
              }}
            >
              {renderSuperCategoryMark(c.icon, 22) ?? fallbackMark(c.slug)}
              <Typography noWrap sx={{ fontSize: 15, fontWeight: 600, lineHeight: 1.2 }}>
                {c.name}
              </Typography>
            </ButtonBase>
          );
        })}
      </Box>
    </Box>
  );
}
