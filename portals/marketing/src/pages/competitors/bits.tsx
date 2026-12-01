import { Chip, Link, Stack, Typography } from '@mui/material';
import { alpha, useTheme } from '@mui/material/styles';
import { HelpTip } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { DIMENSION_HELP, DIMENSION_LABEL } from './copy';
import { useCompetitorFormat, webLink } from './format';
import type { Dimension, Evidence } from './types';

const GOOD = 70;
const FAIR = 40;

type MeasuredTone = 'success' | 'warning' | 'error';

/** The colour of a score that was measured. */
export function toneOf(score: number): MeasuredTone {
  if (score >= GOOD) return 'success';
  return score >= FAIR ? 'warning' : 'error';
}

export const scoreTone = (score: number | null): MeasuredTone | 'default' => (score === null ? 'default' : toneOf(score));

/** A 0-100 score. The number carries the meaning; the colour only repeats it. */
export function ScoreChip({ score, testId }: Readonly<{ score: number | null; testId?: string }>) {
  const { score: label } = useCompetitorFormat();
  return <Chip size="small" variant="outlined" color={scoreTone(score)} label={label(score)} data-testid={testId} />;
}

/** A dimension's name with what it measures behind a help tip. */
export function DimensionName({ dimension }: Readonly<{ dimension: Dimension }>) {
  const { t } = useTranslation();
  return (
    <Stack direction="row" spacing={0.5} component="span" sx={{ alignItems: 'center' }}>
      <span>{t(DIMENSION_LABEL[dimension])}</span>
      <HelpTip title={t(DIMENSION_HELP[dimension])} />
    </Stack>
  );
}

/** An address opened in a new tab; only its words when it is not a web address. */
export function OutLink({ url, children }: Readonly<{ url: string; children: string }>) {
  const href = webLink(url);
  if (!href) return <span>{children}</span>;
  return (
    <Link href={href} target="_blank" rel="noopener noreferrer" sx={{ wordBreak: 'break-word' }}>
      {children}
    </Link>
  );
}

/** The posts and pages a claim rests on. */
export function EvidenceList({ evidence }: Readonly<{ evidence: readonly Evidence[] }>) {
  const { t } = useTranslation();
  if (evidence.length === 0) return null;
  return (
    <Stack spacing={0.25}>
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
        {t('marketing.competitors.evidence')}
      </Typography>
      {evidence.map(({ label, url }) => (
        <Typography key={`${label}-${url}`} variant="body2">
          <OutLink url={url}>{label}</OutLink>
        </Typography>
      ))}
    </Stack>
  );
}

/** A titled list of short sentences, each once; nothing when there are none. */
export function Bullets({ title, items }: Readonly<{ title: string; items: readonly string[] }>) {
  if (items.length === 0) return null;
  return (
    <Stack spacing={0.5}>
      <Typography variant="subtitle2">{title}</Typography>
      <Stack component="ul" spacing={0.25} sx={{ m: 0, pl: 2.5 }}>
        {[...new Set(items)].map((item) => (
          <Typography key={item} component="li" variant="body2">
            {item}
          </Typography>
        ))}
      </Stack>
    </Stack>
  );
}

/** A line with its name above it; nothing when it is empty. */
export function Line({ title, text }: Readonly<{ title: string; text: string }>) {
  if (!text) return null;
  return (
    <Stack spacing={0.25}>
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
        {title}
      </Typography>
      <Typography variant="body2" sx={{ wordBreak: 'break-word' }}>
        {text}
      </Typography>
    </Stack>
  );
}

/** The tint our own row and column wear, so Duncit is found at a glance in a list of competitors. */
export function useOwnTint() {
  const theme = useTheme();
  return alpha(theme.palette.primary.main, theme.palette.action.selectedOpacity);
}
