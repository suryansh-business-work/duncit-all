import type { ReactNode } from 'react';
import { ButtonBase, Stack, Typography } from '@mui/material';
import ChevronRightRoundedIcon from '@mui/icons-material/ChevronRightRounded';

interface Props {
  title: string;
  /** Sits right after the title's words (an ⓘ about the section). */
  titleAfter?: ReactNode;
  /** Right-hand link text, e.g. "See all". Needs `onAction`. */
  actionLabel?: string;
  onAction?: () => void;
  /** The section's own id — the native twin takes the same `testID`. */
  testId?: string;
  /** Id of the action itself, where a screen already addresses its "See all". */
  actionTestId?: string;
}

/**
 * A section's title row (the Home design standard): a bold title on the left,
 * an accent "See all ›" on the right with a 44px tap target. One look for
 * every rail and list on every page. Native twin: components/SectionHeader.
 */
export default function SectionHeader({
  title,
  titleAfter,
  actionLabel,
  onAction,
  testId = 'section-header',
  actionTestId,
}: Readonly<Props>) {
  return (
    <Stack
      data-testid={testId}
      direction="row"
      sx={{ alignItems: 'center', justifyContent: 'space-between', gap: 1, minHeight: 28 }}
    >
      <Stack direction="row" sx={{ alignItems: 'center', gap: 0.5, minWidth: 0 }}>
        <Typography
          data-testid={`${testId}-title`}
          component="h2"
          noWrap
          sx={{ fontSize: '1.1875rem', fontWeight: 700, letterSpacing: '-0.01em', minWidth: 0 }}
        >
          {title}
        </Typography>
        {titleAfter}
      </Stack>
      {actionLabel && onAction ? (
        <ButtonBase
          data-testid={actionTestId ?? `${testId}-action`}
          onClick={onAction}
          sx={(theme) => ({
            flexShrink: 0,
            minHeight: 44,
            px: 0.5,
            gap: 0.25,
            borderRadius: 1,
            color: 'accent.main',
            fontFamily: 'inherit',
            fontSize: 14,
            fontWeight: 600,
            '&:focus-visible': { outline: `2px solid ${theme.palette.primary.main}`, outlineOffset: 2 },
          })}
        >
          {actionLabel}
          <ChevronRightRoundedIcon aria-hidden sx={{ fontSize: 18 }} />
        </ButtonBase>
      ) : null}
    </Stack>
  );
}
