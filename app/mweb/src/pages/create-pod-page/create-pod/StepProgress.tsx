import type { ReactNode } from 'react';
import { Box, ButtonBase, Stack, Typography } from '@mui/material';
import CheckRoundedIcon from '@mui/icons-material/CheckRounded';
import { useTranslation } from '../../../i18n/useTranslation';
import { UI } from '../../../components/ui-standard/layout';
import { STEP_TITLE_KEYS } from './create-pod.steps';
import { popIn } from './motion';

interface Props {
  /** The step on screen (0-based). */
  step: number;
  /** How far through the current step the host is, 0–1: its segment's fill. */
  fill?: number;
  /** Opens an earlier step; later steps open only through Next, which checks this one. */
  onJump: (target: number) => void;
}

// Top-aligned, so the bars stay level when one name takes a second line.
const CELL_SX = { width: '100%', minWidth: 0, minHeight: 44, display: 'flex', flexDirection: 'column', justifyContent: 'flex-start', alignItems: 'flex-start', pt: 1 } as const;

/** One step's segment: the bar (filled with the accent once reached) and its name. */
function Segment({ index, name, done, current, fill }: Readonly<{ index: number; name: string; done: boolean; current: boolean; fill: number }>) {
  const reached = current ? fill : 0;
  return (
    <>
      <Box aria-hidden sx={{ height: 5, width: '100%', borderRadius: 999, bgcolor: 'action.hover', overflow: 'hidden' }}>
        <Box
          data-testid={`create-pod-progress-fill-${index}`}
          data-filled={done || current}
          sx={(theme) => ({
            height: '100%',
            bgcolor: 'primary.main',
            transformOrigin: 'left',
            transform: `scaleX(${done ? 1 : reached})`,
            transition: theme.transitions.create('transform', { duration: theme.transitions.duration.complex }),
          })}
        />
      </Box>
      <Stack direction="row" spacing={0.25} sx={{ alignItems: 'flex-start', minWidth: 0, maxWidth: '100%', mt: 0.5 }}>
        {done && (
          <CheckRoundedIcon
            aria-hidden
            sx={(theme) => ({ fontSize: 14, color: 'primary.main', animation: `${popIn} ${theme.transitions.duration.complex}ms ease-out` })}
          />
        )}
        <Typography variant="caption" sx={{ minWidth: 0, lineHeight: 1.25, overflowWrap: 'anywhere', fontWeight: current ? 700 : 600, color: done || current ? 'text.primary' : 'text.secondary' }}>
          {name}
        </Typography>
      </Stack>
    </>
  );
}

/** The step track: one segment per step with its name under it. Done steps
 * carry a check and are buttons back to themselves; the current one fills with
 * the accent as it opens; later ones wait in the muted ink. The row is an
 * ordered list in a nav named "Step n of N" — a progressbar role would hide the
 * back buttons from screen readers. Native twin: StepProgress. */
export default function StepProgress({ step, fill = 1, onJump }: Readonly<Props>) {
  const { t } = useTranslation();
  const total = STEP_TITLE_KEYS.length;
  return (
    <Box component="nav" aria-label={t('mweb.createPod.stepCounter', { vars: { step: step + 1, total } })}>
      <Stack data-testid="create-pod-progress" component="ol" direction="row" spacing={0.75} sx={{ listStyle: 'none', m: 0, p: 0 }}>
        {STEP_TITLE_KEYS.map((key, index) => {
          const done = index < step;
          const current = index === step;
          const name = t(key);
          const segment = <Segment index={index} name={name} done={done} current={current} fill={fill} />;
          let cell: ReactNode;
          if (done) {
            cell = (
              <ButtonBase
                data-testid={`create-pod-progress-step-${index}`}
                aria-label={t('mweb.createPod.stepGoBack', { vars: { step: name } })}
                onClick={() => onJump(index)}
                sx={(theme) => ({ ...CELL_SX, borderRadius: UI.tileRadius, '&.Mui-focusVisible': { outline: `3px solid ${theme.palette.primary.main}`, outlineOffset: 2 } })}
              >
                {segment}
              </ButtonBase>
            );
          } else {
            cell = (
              <Box data-testid={`create-pod-progress-step-${index}`} aria-current={current ? 'step' : undefined} sx={CELL_SX}>
                {segment}
              </Box>
            );
          }
          return (
            <Box component="li" key={key} sx={{ flex: 1, minWidth: 0 }}>
              {cell}
            </Box>
          );
        })}
      </Stack>
    </Box>
  );
}
