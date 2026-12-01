import { Chip, Tooltip } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import type { SocialQualityMark } from '../../publish.queries';

/** Read aloud and on hover: what the number is, and whether it is still true of the post. */
const LABEL = { fresh: 'marketing.planner.scoreLabel', stale: 'marketing.planner.scoreLabelStale' } as const;

interface Props {
  mark: SocialQualityMark | null;
  /** A score under this needs work. */
  minScore: number;
}

/** A post's quality score, coloured by whether it reaches the team's target and hollow once the post has changed. Nothing for a post never checked. */
export default function QualityChip({ mark, minScore }: Readonly<Props>) {
  const { t } = useTranslation();
  if (!mark) return null;
  const label = t(mark.stale ? LABEL.stale : LABEL.fresh, { vars: { score: mark.score } });
  return (
    <Tooltip title={label}>
      <Chip
        size="small"
        color={mark.score >= minScore ? 'success' : 'warning'}
        variant={mark.stale ? 'outlined' : 'filled'}
        label={t('marketing.planner.scoreChip', { vars: { score: mark.score } })}
        aria-label={label}
        data-testid="planner-quality-chip"
      />
    </Tooltip>
  );
}
