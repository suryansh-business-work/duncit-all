import { Box, LinearProgress, Stack, Typography } from '@mui/material';
import type { StrategicScoreFactor } from '@duncit/gql-types';
import { strategicFactorLabel, strategicReasonLabel, strategicScoreParts } from '@duncit/utils';
import { useTranslation } from '../i18n';

function Factor({ part }: Readonly<{ part: StrategicScoreFactor }>) {
  const { t } = useTranslation();
  const label = strategicFactorLabel(t, part.factor);
  const reason = strategicReasonLabel(t, part.reason);
  return (
    <Box component="li" data-testid={`strategic-factor-${part.factor}`}>
      <Stack direction="row" spacing={1} sx={{ justifyContent: 'space-between' }}>
        <Typography variant="body2">{label}</Typography>
        <Typography variant="body2">{t('strategic.units.outOf', { vars: { points: part.points, max: part.max } })}</Typography>
      </Stack>
      <LinearProgress variant="determinate" value={part.max > 0 ? (part.points / part.max) * 100 : 0} aria-label={label} />
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
        {part.detail ? `${reason}: ${part.detail}` : reason}
      </Typography>
    </Box>
  );
}

const LIST = { listStyle: 'none', m: 0, p: 0 } as const;

/** What earned points, then what nobody has proven, kept apart. */
export default function ScoreFactors({ breakdown }: Readonly<{ breakdown: StrategicScoreFactor[] }>) {
  const { t } = useTranslation();
  const { proven, missing } = strategicScoreParts({ breakdown });
  const list = (parts: StrategicScoreFactor[]) => (
    <Stack component="ul" spacing={1.25} sx={LIST}>
      {parts.map((part) => (
        <Factor key={part.factor} part={part} />
      ))}
    </Stack>
  );
  return (
    <>
      {list(proven)}
      {missing.length > 0 ? (
        <>
          <Typography variant="body2" component="h4">
            {t('strategic.scores.missing')}
          </Typography>
          {list(missing)}
        </>
      ) : null}
    </>
  );
}
