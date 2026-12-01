import { useEffect, useState } from 'react';
import { Alert, Box, LinearProgress, Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import type { FrameState, PreviewMode, PreviewTheme } from './bridge';
import { scaleFor, type Screen } from './sizes';
import { useSiteFrame, type FrameCommand } from './useSiteFrame';

interface Props {
  url: string;
  origin: string;
  config: unknown;
  mode: PreviewMode;
  theme: PreviewTheme;
  screen: Screen;
  /** Names the frame, and stands above it when there are two. */
  title: string;
  showTitle?: boolean;
  command?: FrameCommand | null;
  onState?: (state: FrameState) => void;
}

/** The room the frame has, followed as the window and the split change. */
function useRoom() {
  const [box, setBox] = useState<HTMLDivElement | null>(null);
  const [room, setRoom] = useState(0);
  useEffect(() => {
    if (!box) return undefined;
    const measure = () => setRoom(box.clientWidth);
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    measure();
    return () => observer.disconnect();
  }, [box]);
  return { setBox, room };
}

/** The real website, opened on the preview link in a screen of the size that was picked. */
export default function PreviewFrame({ url, origin, config, mode, theme, screen, title, showTitle = false, command, onState }: Readonly<Props>) {
  const { t } = useTranslation();
  const { frame, ready, silent } = useSiteFrame({ url, origin, config, mode, theme, command, onState });
  const { setBox, room } = useRoom();
  const scale = scaleFor(screen, room);

  return (
    <Stack spacing={1} sx={{ minWidth: 0 }}>
      {showTitle && <Typography variant="subtitle2">{title}</Typography>}
      {!ready && !silent && <LinearProgress aria-label={t('marketing.websiteExperience.preview.opening')} />}
      {silent && <Alert severity="warning">{t('marketing.websiteExperience.preview.silent')}</Alert>}
      <Box ref={setBox} sx={{ width: '100%', display: 'flex', justifyContent: 'center', overflow: 'hidden' }}>
        <Box sx={{ width: screen.width * scale, height: screen.height * scale, border: 1, borderColor: 'divider', borderRadius: 1, overflow: 'hidden', bgcolor: 'background.paper' }}>
          <Box
            component="iframe"
            ref={frame}
            key={url}
            src={url}
            title={title}
            // It may run and keep its own storage, and may not move this page or open windows.
            sandbox="allow-scripts allow-same-origin allow-forms"
            referrerPolicy="strict-origin-when-cross-origin"
            data-testid="preview-frame"
            sx={{ width: screen.width, height: screen.height, border: 0, display: 'block', transform: `scale(${scale})`, transformOrigin: 'top left' }}
          />
        </Box>
      </Box>
    </Stack>
  );
}
