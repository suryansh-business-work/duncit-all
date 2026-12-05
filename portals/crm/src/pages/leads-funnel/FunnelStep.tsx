import { Box, Chip, Stack, Typography, keyframes } from '@mui/material';
import { useTheme } from '@mui/material/styles';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';
import { useTranslation } from '@duncit/shell';
import { tokens } from '@duncit/theme';
import type { FunnelStage } from '../../api/leadStages.gql';
import { crmFunnelPercent } from '@duncit/utils';
import { stageColours } from '../../lib/stageTone';

/** Steps settle in one after another, top first; nothing moves for a reader who asked for less motion. */
const settle = keyframes`
  from { opacity: 0; transform: translateY(-4px) scaleX(0.97); }
  to { opacity: 1; transform: none; }
`;
const STAGGER_MS = 60;

/** Read by a screen reader, not shown: the visible name and count are the same words. */
const SR_ONLY = {
  position: 'absolute',
  width: '1px',
  height: '1px',
  margin: '-1px',
  padding: 0,
  overflow: 'hidden',
  clip: 'rect(0 0 0 0)',
  whiteSpace: 'nowrap',
  border: 0,
} as const;

interface Props {
  stage: FunnelStage;
  index: number;
  /** Top edge, percent of the funnel's width. */
  width: number;
  /** Bottom edge: the next step's top, so the steps taper into each other. */
  bottomWidth: number;
  isBottleneck: boolean;
}

/** A small count on the step, on the page surface so it reads on any stage colour. */
function StepPill({ label, testId }: Readonly<{ label: string; testId: string }>) {
  return (
    <Box
      component="span"
      data-testid={testId}
      sx={{ bgcolor: 'background.paper', color: 'text.primary', borderRadius: 1, px: 0.75, typography: 'caption', fontWeight: 600, lineHeight: 1.6 }}
    >
      {label}
    </Box>
  );
}

/** One trapezoid of the funnel: the stage, how many leads reached it, and where it loses or holds them too long. */
export default function FunnelStep({ stage, index, width, bottomWidth, isBottleneck }: Readonly<Props>) {
  const { t } = useTranslation();
  const theme = useTheme();
  const { fill, text } = stageColours(theme, stage.tone);
  const top = (100 - width) / 2;
  const bottom = (100 - bottomWidth) / 2;
  const points = `${top},0 ${100 - top},0 ${100 - bottom},100 ${bottom},100`;
  const conversion = crmFunnelPercent(stage.conversion_from_previous);

  return (
    <Box role="listitem" data-testid={`funnel-step-${index}`} sx={{ gridColumn: 2, gridRow: index + 1, minWidth: 0 }}>
      {index > 0 && (
        <Typography component="p" variant="caption" data-testid={`funnel-step-${index}-conversion`} sx={{ color: 'text.secondary', textAlign: 'center', py: 0.5 }}>
          {conversion === null ? t('crmFunnel.common.noValue') : t('crmFunnel.funnel.step.conversion', { vars: { percent: conversion } })}
        </Typography>
      )}
      <Box
        sx={{
          position: 'relative',
          minHeight: 64,
          py: 1,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          animation: `${settle} ${tokens.motion.slow}ms ${tokens.motion.ease} both`,
          animationDelay: `${index * STAGGER_MS}ms`,
          '@media (prefers-reduced-motion: reduce)': { animation: 'none' },
        }}
      >
        <Box component="svg" aria-hidden focusable="false" viewBox="0 0 100 100" preserveAspectRatio="none" sx={{ position: 'absolute', inset: 0, width: '100%', height: '100%', overflow: 'visible' }}>
          {/* The same-colour round-joined stroke rounds the trapezoid's corners. */}
          <polygon points={points} fill={fill} stroke={fill} strokeWidth={10} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        </Box>
        <Stack spacing={0.25} sx={{ position: 'relative', width: `${bottomWidth}%`, minWidth: 0, px: 1.5, color: text, alignItems: 'center', textAlign: 'center' }}>
          <Box component="span" sx={SR_ONLY}>
            {t('crmFunnel.funnel.step.aria', { vars: { name: stage.name, reached: stage.reached, current: stage.current } })}
          </Box>
          <Typography aria-hidden variant="body2" noWrap sx={{ fontWeight: 700, color: 'inherit', maxWidth: '100%' }}>
            {stage.name}
          </Typography>
          <Typography aria-hidden variant="caption" noWrap sx={{ color: 'inherit', maxWidth: '100%' }}>
            {t('crmFunnel.funnel.step.reached', { vars: { count: stage.reached } })}
          </Typography>
          <Stack direction="row" useFlexGap sx={{ flexWrap: 'wrap', justifyContent: 'center', gap: 0.5 }}>
            {stage.stale > 0 && <StepPill testId={`funnel-step-${index}-stale`} label={t('crmFunnel.funnel.step.stale', { vars: { count: stage.stale } })} />}
            {stage.lost_here > 0 && (
              <StepPill testId={`funnel-step-${index}-lost`} label={t('crmFunnel.funnel.step.lostHere', { vars: { count: stage.lost_here } })} />
            )}
            {isBottleneck && (
              <Chip size="small" color="warning" icon={<WarningAmberIcon />} label={t('crmFunnel.funnel.step.bottleneck')} data-testid="funnel-bottleneck" />
            )}
          </Stack>
        </Stack>
      </Box>
    </Box>
  );
}
