import { Box } from '@mui/material';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import { DuncitButton } from '@duncit/buttons';
import { tokens } from '@duncit/theme';
import { useTranslation } from '../i18n/useTranslation';
import { TaskbarClock } from './TaskbarClock';
import { TaskbarWindows } from './TaskbarWindows';

/**
 * The height a viewport-fixed overlay gets, so it ends where the taskbar starts.
 *
 * Every Drawer's paper is `position: fixed`, which measures against the
 * VIEWPORT rather than against the shell's column, so it runs the full height
 * whatever the layout does — and the taskbar, which paints above it, swallows
 * its last row: the sidebar's caption, the apps list's final tool, the Agent's
 * composer. Subtracting the bar is the fix; bottom padding only moves the
 * content up inside a paper that is still 40px too tall.
 */
export const ABOVE_TASKBAR_HEIGHT = `calc(100% - ${tokens.size.taskbarHeight}px)`;

/**
 * The strip along the bottom of every console.
 *
 * It is a row of the shell's own column rather than a `position: fixed` bar, so
 * the page above it is genuinely shorter instead of scrolling underneath it —
 * a fixed bar over a scrolling page hides the last row of every table, and no
 * amount of bottom padding gets that right on all seventeen consoles.
 *
 * `onOpenAgent` is passed on a phone, where the Agent's edge tab would sit on
 * top of the page: its way in is then a button on this row, which covers nothing.
 */
export function Taskbar({ onOpenAgent }: Readonly<{ onOpenAgent?: () => void }>) {
  const { t } = useTranslation();

  return (
    <Box
      component="footer"
      aria-label={t('shell.taskbar.label')}
      sx={{
        height: `${tokens.size.taskbarHeight}px`,
        flexShrink: 0,
        display: 'flex',
        alignItems: 'center',
        gap: 1,
        px: 1,
        // From `md` the content panel's own frame is the edge above the bar.
        borderTop: { xs: 1, md: 0 },
        borderColor: 'divider',
        bgcolor: 'background.default',
        // Above the sidebar's drawer paper, which is fixed to the viewport.
        zIndex: (theme) => theme.zIndex.drawer + 3,
      }}
    >
      <TaskbarWindows />
      <Box sx={{ flex: 1 }} />
      {onOpenAgent && (
        <DuncitButton
          size="small"
          startIcon={<AutoAwesomeIcon fontSize="small" />}
          onClick={onOpenAgent}
          aria-label={t('shell.agent.open')}
          data-testid="shell-agent-taskbar"
        >
          {t('shell.agent.title')}
        </DuncitButton>
      )}
      <TaskbarClock />
    </Box>
  );
}
