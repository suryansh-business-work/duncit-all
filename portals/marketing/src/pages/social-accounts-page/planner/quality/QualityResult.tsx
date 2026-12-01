import { Alert, Box, Stack, Typography } from '@mui/material';
import ContentPasteGoIcon from '@mui/icons-material/ContentPasteGo';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/app-settings';
import type { PostQuality, QualityParameterScore } from '../queries';
import ScoreBar from './ScoreBar';

interface Props {
  quality: PostQuality;
  /** A score under this needs work. */
  minScore: number;
  /** Put the suggested text into the post; left out where the post can no longer change. */
  onUseText?: (text: string) => void;
}

/** One parameter: its score, why, and what to change. */
function ParameterRow({ parameter, minScore }: Readonly<{ parameter: QualityParameterScore; minScore: number }>) {
  const { t } = useTranslation();
  return (
    <Box component="li" data-testid="planner-quality-parameter">
      <ScoreBar
        name={parameter.name}
        value={t('marketing.planner.parameterValue', { vars: { score: parameter.score } })}
        percent={parameter.score * 10}
        minScore={minScore}
        note={parameter.reason}
      />
      {parameter.fix && <Typography variant="body2">{t('marketing.planner.whatToChange', { vars: { fix: parameter.fix } })}</Typography>}
    </Box>
  );
}

/** What the AI made of a post: its score, each quality parameter with the reason and the fix, and a suggested text. */
export default function QualityResult({ quality, minScore, onUseText }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <Stack spacing={2} data-testid="planner-quality-result">
      <ScoreBar
        name={t('marketing.planner.qualityTitle')}
        value={t('marketing.planner.scoreValue', { vars: { score: quality.score } })}
        percent={quality.score}
        minScore={minScore}
        note={quality.score < minScore ? t('marketing.planner.needsWork', { vars: { min: minScore } }) : undefined}
      />
      {quality.stale && <Alert severity="info">{t('marketing.planner.qualityStaleNote')}</Alert>}
      {quality.summary && <Typography variant="body2">{quality.summary}</Typography>}
      <Stack component="ul" spacing={1.5} sx={{ listStyle: 'none', m: 0, p: 0 }}>
        {quality.parameters.map((parameter) => (
          <ParameterRow key={parameter.name} parameter={parameter} minScore={minScore} />
        ))}
      </Stack>
      {quality.improved_text && (
        <Box sx={{ border: 1, borderColor: 'divider', borderRadius: 1, p: 1.5 }}>
          <Typography variant="subtitle2" component="h4">
            {t('marketing.planner.improvedText')}
          </Typography>
          <Typography variant="body2" sx={{ whiteSpace: 'pre-line', my: 1 }} data-testid="planner-improved-text">
            {quality.improved_text}
          </Typography>
          {onUseText && (
            <DuncitButton size="small" variant="outlined" startIcon={<ContentPasteGoIcon />} onClick={() => onUseText(quality.improved_text)} data-testid="planner-use-text">
              {t('marketing.planner.useText')}
            </DuncitButton>
          )}
        </Box>
      )}
    </Stack>
  );
}
