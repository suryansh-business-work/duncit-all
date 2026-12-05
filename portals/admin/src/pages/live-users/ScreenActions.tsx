import type { ReactNode } from 'react';
import { Stack, Tooltip } from '@mui/material';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import FullscreenExitIcon from '@mui/icons-material/FullscreenExit';
import FullscreenIcon from '@mui/icons-material/Fullscreen';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import { DuncitIconButton } from '@duncit/buttons';
import { createLogger, fireAndForget } from '@duncit/logs';
import { useFullscreen, useTranslation } from '@duncit/shell';

const LOGGER = createLogger('portal');

interface Props {
  /** The address the copy and new-tab buttons use (the TV screen, with the filters on screen). */
  url: string;
  onCopy: (text: string) => void;
  /** Hides "Open in new tab" where the page already is that address. */
  newTab?: boolean;
  /** Extra buttons before the rest (Share link, Back). */
  children?: ReactNode;
}

function Action({ label, onClick, icon, id }: Readonly<{ label: string; onClick: () => void; icon: ReactNode; id: string }>) {
  return (
    <Tooltip title={label}>
      <DuncitIconButton aria-label={label} onClick={onClick} data-testid={`live-action-${id}`}>
        {icon}
      </DuncitIconButton>
    </Tooltip>
  );
}

/** Copy link, Open in new tab and Full screen, for the console page and the TV screen alike. */
export default function ScreenActions({ url, onCopy, newTab = true, children }: Readonly<Props>) {
  const { t } = useTranslation();
  const fullscreen = useFullscreen();

  return (
    <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center' }} data-testid="live-actions">
      {children}
      <Action id="copy" label={t('admin.liveUsers.actions.copy')} onClick={() => onCopy(url)} icon={<ContentCopyIcon />} />
      {newTab && <Action id="new-tab" label={t('admin.liveUsers.actions.openTab')} onClick={() => globalThis.open(url, '_blank', 'noopener')} icon={<OpenInNewIcon />} />}
      {fullscreen.supported && (
        <Action
          id="fullscreen"
          label={t(fullscreen.on ? 'admin.liveUsers.actions.exitFullscreen' : 'admin.liveUsers.actions.fullscreen')}
          onClick={() => fireAndForget(fullscreen.toggle(), LOGGER, 'live-users', 'fullscreen')}
          icon={fullscreen.on ? <FullscreenExitIcon /> : <FullscreenIcon />}
        />
      )}
    </Stack>
  );
}
