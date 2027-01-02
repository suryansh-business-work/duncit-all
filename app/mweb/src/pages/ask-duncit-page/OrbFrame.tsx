import { useCallback, useEffect, useMemo, useRef } from 'react';
import { Box, useTheme } from '@mui/material';
import { askOrbDocument, type AskOrbState } from '@duncit/utils';
import { useTranslation } from '../../i18n/useTranslation';

interface Props {
  state: AskOrbState;
  size: number;
  /** Room for the glow and ripples around the sphere; off for the small mark. */
  halo?: boolean;
  testId: string;
}

/** The shared orb page in a sandboxed frame. Decorative. Native twin: OrbView. */
export default function OrbFrame({ state, size, halo = true, testId }: Readonly<Props>) {
  const { t } = useTranslation();
  const { palette } = useTheme();
  const frame = useRef<HTMLIFrameElement>(null);
  const latest = useRef(state);
  latest.current = state;
  // `brand` is Duncit's own palette entry: a bare theme falls back to the primary colour.
  const brand = palette.brand?.main ?? palette.primary.main;
  const colors = useMemo(
    () => ({ primary: palette.primary.main, brand, info: palette.info.main }),
    [palette.primary.main, brand, palette.info.main]
  );
  // The state it opens in is read once: a later change is a message, not a reload.
  const page = useMemo(() => askOrbDocument({ colors, state: latest.current, halo }), [colors, halo]);
  const tell = useCallback(() => {
    // The frame is sandboxed without an origin of its own, so '*' is the only target that reaches it.
    frame.current?.contentWindow?.postMessage({ askOrb: latest.current }, '*');
  }, []);
  useEffect(tell, [state, tell]);

  return (
    <Box aria-hidden="true" data-testid={testId} data-orb-state={state} sx={{ width: size, height: size, flexShrink: 0, pointerEvents: 'none' }}>
      <Box
        component="iframe"
        ref={frame}
        title={t('askDuncit.title')}
        srcDoc={page}
        sandbox="allow-scripts"
        tabIndex={-1}
        onLoad={tell}
        sx={{ width: '100%', height: '100%', border: 0, display: 'block', background: 'transparent', colorScheme: 'normal' }}
      />
    </Box>
  );
}
