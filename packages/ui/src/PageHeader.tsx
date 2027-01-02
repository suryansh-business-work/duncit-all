import type { ReactNode } from 'react';
import { Box, Stack, Typography } from '@mui/material';
import type { SxProps, Theme } from '@mui/material/styles';
import { mergeSx } from './mergeSx';

export interface PageHeaderProps {
  title: ReactNode;
  subtitle?: ReactNode;
  /** Filters / buttons. Below the title on a phone, on the right of it from `sm` up. */
  actions?: ReactNode;
  /** Leading icon. It stays beside the title at every width. */
  icon?: ReactNode;
  /** Default 'h5'. */
  titleVariant?: 'h4' | 'h5' | 'h6';
  /** Defaults to the theme's heading weight for `titleVariant`. */
  titleWeight?: number;
  sx?: SxProps<Theme>;
}

/** Applied after the caller's `sx`, so no override can put a phone's header back in one row. */
const stackOnPhone: SxProps<Theme> = (theme: Theme) => ({
  [theme.breakpoints.down('sm')]: { flexDirection: 'column', alignItems: 'stretch', flexWrap: 'nowrap' },
});

/** With an icon the title takes the room left of the actions, so a long subtitle wraps under itself. */
const iconRow: SxProps<Theme> = (theme: Theme) => ({
  alignItems: 'center',
  minWidth: 0,
  [theme.breakpoints.up('sm')]: { flex: `1 1 ${theme.spacing(40)}` },
});

/**
 * The standard page title + subtitle block used at the top of dashboards and
 * list pages across every portal.
 */
export function PageHeader({ title, subtitle, actions, icon, titleVariant = 'h5', titleWeight, sx }: Readonly<PageHeaderProps>) {
  const text = (
    <Box sx={{ minWidth: 0 }}>
      {/* The page's one h1 whatever size it is drawn at: the variant is how it
          looks, the element is what a screen reader navigates by (WCAG 1.3.1). */}
      <Typography variant={titleVariant} component="h1" data-testid="page-header-title" sx={{ fontWeight: titleWeight, overflowWrap: 'anywhere' }}>
        {title}
      </Typography>
      {subtitle != null && (
        <Typography variant="body2" sx={{
          color: "text.secondary"
        }}>
          {subtitle}
        </Typography>
      )}
    </Box>
  );
  const block = icon ? (
    <Stack direction="row" spacing={1} sx={iconRow}>
      {icon}
      {text}
    </Stack>
  ) : text;
  if (actions) {
    return (
      <Stack
        direction="row"
        data-testid="page-header"
        sx={mergeSx(
          mergeSx({
            alignItems: "flex-start",
            justifyContent: "space-between",
            flexWrap: "wrap"
          }, mergeSx({ gap: 2 }, sx)),
          stackOnPhone,
        )}>
        {block}
        <Stack
          direction="row"
          sx={{
            alignItems: "center",
            flexWrap: "wrap",
            gap: 1,
            '&:empty': { display: 'none' }
          }}>
          {actions}
        </Stack>
      </Stack>
    );
  }
  return <Box data-testid="page-header" sx={sx}>{block}</Box>;
}
