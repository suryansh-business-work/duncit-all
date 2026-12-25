import { useState, type ReactNode } from 'react';
import { Badge, Popover, Stack, Tooltip } from '@mui/material';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import MoreVertIcon from '@mui/icons-material/MoreVert';
import { DuncitButton, DuncitIconButton } from '@duncit/buttons';
import { BackgroundJobsIndicator, useBackgroundJobs } from '../background-jobs';
import { useTranslation } from '../i18n/useTranslation';

interface Props {
  /** The portal's own header buttons. */
  actions?: ReactNode;
  onOpenAgent?: () => void;
}

/**
 * What a narrow header has no room for: the portal's buttons, the running
 * tasks and the Agent. A dot on the button says tasks are waiting inside.
 */
export function HeaderOverflowMenu({ actions, onOpenAgent }: Readonly<Props>) {
  const { t } = useTranslation();
  const jobs = useBackgroundJobs();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const close = () => setAnchor(null);
  const label = t('shell.chrome.more');

  return (
    <>
      <Tooltip title={label}>
        <DuncitIconButton
          size="small"
          onClick={(event) => setAnchor(event.currentTarget)}
          aria-label={label}
          aria-haspopup="dialog"
          aria-expanded={anchor ? 'true' : 'false'}
          data-testid="shell-header-more"
        >
          <Badge color="primary" variant="dot" invisible={!jobs?.jobs.length}>
            <MoreVertIcon fontSize="small" />
          </Badge>
        </DuncitIconButton>
      </Tooltip>
      {/* Kept mounted: a button in here opens its own dialog, which must outlive the menu closing. */}
      <Popover
        open={Boolean(anchor)}
        anchorEl={anchor}
        onClose={close}
        keepMounted
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        transformOrigin={{ vertical: 'top', horizontal: 'right' }}
        slotProps={{ paper: { role: 'dialog', 'aria-label': label } }}
      >
        {/* Only hears the clicks of the real buttons inside (mouse or keyboard), to close after them. */}
        <Stack role="presentation" spacing={1} onClick={close} sx={{ p: 1.5, alignItems: 'stretch' }}>
          {actions}
          <BackgroundJobsIndicator />
          {onOpenAgent && (
            <DuncitButton size="small" variant="text" color="inherit" startIcon={<AutoAwesomeIcon fontSize="small" />} onClick={onOpenAgent} data-testid="shell-header-agent">
              {t('shell.agent.title')}
            </DuncitButton>
          )}
        </Stack>
      </Popover>
    </>
  );
}
