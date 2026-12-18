import { Box, LinearProgress, Stack, Typography } from '@mui/material';
import type { StrategicScoreFactor } from '@duncit/gql-types';
import { useDateFormat } from '@duncit/app-settings';
import { strategicFactorLabel, strategicReasonLabel, strategicScoreParts } from '@duncit/utils';
import { useTranslation } from '../i18n';
import { ScoreChip } from '../StrategicChips';
import type { Compatibility } from '../types';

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

/** One direction of the pair: what earned points, then what nobody has proven, kept apart. */
export default function ScoreBreakdown({ title, compatibility }: Readonly<{ title: string; compatibility: Compatibility | null | undefined }>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const { proven, missing } = strategicScoreParts(compatibility ?? { breakdown: [] });
  return (
    <Stack component="section" spacing={1.25} aria-label={title}>
      <Stack direction="row" spacing={1} sx={{ justifyContent: 'space-between', alignItems: 'center' }}>
        <Typography variant="subtitle2" component="h3">
          {title}
        </Typography>
        <ScoreChip score={compatibility?.score} />
      </Stack>
      {compatibility ? (
        <>
          <Stack component="ul" spacing={1.25} sx={LIST}>
            {proven.map((part) => (
              <Factor key={part.factor} part={part} />
            ))}
          </Stack>
          {missing.length > 0 ? (
            <>
              <Typography variant="body2" component="h4">
                {t('strategic.scores.missing')}
              </Typography>
              <Stack component="ul" spacing={1.25} sx={LIST}>
                {missing.map((part) => (
                  <Factor key={part.factor} part={part} />
                ))}
              </Stack>
            </>
          ) : null}
          <Typography variant="caption" sx={{ color: 'text.secondary' }}>
            {t('strategic.scores.version', { vars: { rules: compatibility.rules_version, weights: compatibility.weights_version, date: formatDateTime(compatibility.calculated_at) } })}
          </Typography>
        </>
      ) : (
        <Typography variant="body2">{t('strategic.scores.notScored')}</Typography>
      )}
    </Stack>
  );
}
