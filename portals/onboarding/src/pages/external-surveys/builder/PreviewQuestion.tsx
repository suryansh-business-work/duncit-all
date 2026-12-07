import { Box, Checkbox, FormControlLabel, MenuItem, Radio, Rating, Stack, TextField, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import type { QuestionValues } from './external-survey.types';

const NPS_SCALE = Array.from({ length: 11 }, (_, i) => i);

/** The answer control a question shows on duncit.com, drawn inert for the preview. */
function AnswerPreview({ question }: Readonly<{ question: QuestionValues }>) {
  const { t } = useTranslation();
  const labels = question.options.map((o, i) => o.label || t('externalSurveys.builder.optionLabel', { vars: { n: i + 1 } }));
  switch (question.type) {
    case 'SINGLE_CHOICE':
    case 'MULTI_CHOICE':
      return (
        <Stack>
          {labels.map((label, i) => (
            <FormControlLabel key={`${label}-${i}`} disabled control={question.type === 'SINGLE_CHOICE' ? <Radio /> : <Checkbox />} label={label} />
          ))}
        </Stack>
      );
    case 'DROPDOWN':
      return (
        <TextField select size="small" disabled value="" label={t('externalSurveys.builder.preview.choose')} sx={{ minWidth: 220 }}>
          {labels.map((label, i) => (
            <MenuItem key={`${label}-${i}`} value={label}>
              {label}
            </MenuItem>
          ))}
        </TextField>
      );
    case 'IMAGE_CHOICE':
      return (
        <Box sx={{ display: 'grid', gap: 1, gridTemplateColumns: 'repeat(auto-fill, minmax(120px, 1fr))' }}>
          {question.options.map((o, i) => (
            <Box key={`${o.label}-${i}`} sx={{ border: 1, borderColor: 'divider', borderRadius: 2, overflow: 'hidden' }}>
              {o.image_url && <Box component="img" src={o.image_url} alt={labels[i]} sx={{ width: '100%', aspectRatio: '4 / 3', objectFit: 'cover', display: 'block' }} />}
              <Typography variant="body2" sx={{ p: 1 }}>
                {labels[i]}
              </Typography>
            </Box>
          ))}
        </Box>
      );
    case 'YES_NO':
      return (
        <ToggleButtonGroup disabled size="small">
          <ToggleButton value="YES">{t('externalSurveys.common.yes')}</ToggleButton>
          <ToggleButton value="NO">{t('externalSurveys.common.no')}</ToggleButton>
        </ToggleButtonGroup>
      );
    case 'RATING':
      return <Rating readOnly max={Number(question.scale_max)} value={0} />;
    case 'NPS':
      return (
        <ToggleButtonGroup disabled size="small" sx={{ flexWrap: 'wrap' }}>
          {NPS_SCALE.map((n) => (
            <ToggleButton key={n} value={n}>
              {n}
            </ToggleButton>
          ))}
        </ToggleButtonGroup>
      );
    case 'SECTION':
      return null;
    default:
      return (
        <TextField
          disabled
          size="small"
          fullWidth
          multiline={question.type === 'LONG_TEXT'}
          minRows={question.type === 'LONG_TEXT' ? 3 : undefined}
          placeholder={question.placeholder || t(`externalSurveys.builder.preview.placeholder.${question.type}`)}
        />
      );
  }
}

/** One question as the person answering sees it. */
export default function PreviewQuestion({ question, number }: Readonly<{ question: QuestionValues; number: number }>) {
  const { t } = useTranslation();
  const isSection = question.type === 'SECTION';
  return (
    <Stack spacing={1} sx={{ py: 1.5, borderTop: isSection ? 2 : 0, borderColor: 'primary.main' }}>
      <Typography variant={isSection ? 'h6' : 'subtitle1'} component="p" sx={{ fontWeight: 600 }}>
        {isSection ? '' : `${number}. `}
        {question.title || t('externalSurveys.builder.preview.untitled')}
        {question.required && !isSection && (
          <Box component="span" sx={{ color: 'error.main' }} aria-label={t('externalSurveys.builder.required')}>
            {' *'}
          </Box>
        )}
      </Typography>
      {question.description && (
        <Typography variant="body2" sx={{ color: 'text.secondary', whiteSpace: 'pre-line' }}>
          {question.description}
        </Typography>
      )}
      {question.image_url && <Box component="img" src={question.image_url} alt="" sx={{ maxWidth: '100%', maxHeight: 240, borderRadius: 2, objectFit: 'cover' }} />}
      <AnswerPreview question={question} />
    </Stack>
  );
}
