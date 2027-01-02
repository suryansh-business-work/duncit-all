import type { Theme } from '@mui/material/styles';
import { layout, radii, spacing } from '@duncit/auth-tokens';
import { softGround } from './phone';

/**
 * The host's theme with the app's look added at phone width: borderless
 * rounded cards, pill chips and tabs, and a segmented toggle. Added as theme
 * variants, so a component's own `sx` still wins.
 */
export function withPhoneLook(theme: Theme): Theme {
  const phone = theme.breakpoints.down('sm');
  const soft = softGround(theme);
  const pill = radii.pill;
  const gap = spacing.sm;
  const own = theme.components ?? {};
  const selected = { backgroundColor: theme.palette.primary.main, color: theme.palette.primary.contrastText };

  return {
    ...theme,
    components: {
      ...own,
      MuiCard: {
        ...own.MuiCard,
        variants: [...(own.MuiCard?.variants ?? []), { props: {}, style: { [phone]: { borderColor: 'transparent', borderRadius: radii.xl } } }],
      },
      MuiCardContent: {
        ...own.MuiCardContent,
        variants: [...(own.MuiCardContent?.variants ?? []), { props: {}, style: { [phone]: { padding: spacing.card, '&:last-child': { paddingBottom: spacing.card } } } }],
      },
      MuiChip: {
        ...own.MuiChip,
        variants: [
          ...(own.MuiChip?.variants ?? []),
          {
            props: {},
            style: {
              [phone]: {
                '&.MuiChip-clickable': { height: layout.touchTargetIos, paddingInline: gap },
                '&.MuiChip-clickable.MuiChip-outlined': { borderColor: 'transparent', backgroundColor: soft },
              },
            },
          },
        ],
      },
      MuiToggleButtonGroup: {
        ...own.MuiToggleButtonGroup,
        variants: [
          ...(own.MuiToggleButtonGroup?.variants ?? []),
          {
            props: {},
            style: {
              [phone]: {
                display: 'flex',
                alignSelf: 'stretch',
                gap: spacing.xs,
                padding: spacing.xs,
                borderRadius: pill,
                backgroundColor: soft,
                '& .MuiToggleButtonGroup-grouped.MuiToggleButtonGroup-grouped': { flex: 1, margin: 0, border: 0, borderRadius: pill, minHeight: layout.touchTargetIos },
                '& .MuiToggleButton-root.Mui-selected': { backgroundColor: theme.palette.background.paper, color: theme.palette.text.primary },
              },
            },
          },
        ],
      },
      MuiTabs: {
        ...own.MuiTabs,
        variants: [
          ...(own.MuiTabs?.variants ?? []),
          {
            props: {},
            style: {
              [phone]: {
                '& .MuiTabs-indicator': { display: 'none' },
                '& .MuiTabs-list': { flexWrap: 'wrap', gap },
                '& .MuiTabs-list .MuiTab-root': { minHeight: layout.touchTargetIos, borderRadius: pill, backgroundColor: soft, color: theme.palette.text.primary },
                '& .MuiTabs-list .MuiTab-root.Mui-selected': selected,
              },
            },
          },
        ],
      },
    },
  };
}
