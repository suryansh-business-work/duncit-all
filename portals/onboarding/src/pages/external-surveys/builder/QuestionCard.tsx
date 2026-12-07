import { useState, type DragEvent } from 'react';
import { Controller, useFormContext, useWatch } from 'react-hook-form';
import { Box, Chip, Paper, Stack, Tooltip } from '@mui/material';
import DragIndicatorIcon from '@mui/icons-material/DragIndicator';
import { RhfSwitch, RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/app-settings';
import ImageDropField from '../../../components/image-drop-field/ImageDropField';
import { questionTypeLabel } from '../labels';
import QuestionCardActions from './QuestionCardActions';
import QuestionTypeFields from './QuestionTypeFields';
import QuestionTypeSelect from './QuestionTypeSelect';
import { QuestionTypeIcon } from './QuestionTypeIcon';
import { isSurveyDrag, startMoveDrag } from './dnd';
import { IMAGE_FOLDER, SURVEY_LIMITS, type ExternalSurveyFormValues } from './external-survey.types';

interface Props {
  index: number;
  total: number;
  onMove: (from: number, to: number) => void;
  onDuplicate: (index: number) => void;
  onRemove: (index: number) => void;
  /** Something from the palette or another card was dropped on this one: it goes here. */
  onDropAt: (event: DragEvent, index: number) => void;
}

const K = 'externalSurveys.builder';

/** One question on the canvas: its handle, type, wording, picture and the fields its type needs. */
export default function QuestionCard({ index, total, onMove, onDuplicate, onRemove, onDropAt }: Readonly<Props>) {
  const { t } = useTranslation();
  const { control } = useFormContext<ExternalSurveyFormValues>();
  const type = useWatch({ control, name: `questions.${index}.type` });
  const [over, setOver] = useState(false);
  const number = index + 1;
  const isSection = type === 'SECTION';

  const onDragOver = (event: DragEvent) => {
    if (!isSurveyDrag(event)) return;
    event.preventDefault();
    setOver(true);
  };

  return (
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- drag-and-drop target only; the card's move up/down buttons reorder it by keyboard (WCAG 2.1.1)
    <Paper
      variant="outlined"
      role="group"
      aria-label={t(`${K}.questionNumber`, { vars: { n: number, type: questionTypeLabel(t, type) } })}
      onDragOver={onDragOver}
      onDragLeave={() => setOver(false)}
      onDrop={(event) => {
        setOver(false);
        onDropAt(event, index);
      }}
      data-testid={`question-card-${index}`}
      sx={{
        p: 2,
        borderLeft: 4,
        borderLeftColor: isSection ? 'secondary.main' : 'primary.main',
        borderTopColor: over ? 'primary.main' : 'divider',
        borderTopWidth: over ? 3 : 1,
        transition: (theme) => theme.transitions.create(['border-color', 'border-width']),
      }}
    >
      <Stack spacing={1.5}>
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap', rowGap: 1 }}>
          <Tooltip title={t(`${K}.dragHandle`)}>
            <Box
              draggable
              onDragStart={(event) => startMoveDrag(event, index)}
              aria-hidden
              sx={{ cursor: 'grab', color: 'text.secondary', display: 'flex' }}
              data-testid={`question-handle-${index}`}
            >
              <DragIndicatorIcon />
            </Box>
          </Tooltip>
          <Chip size="small" icon={<QuestionTypeIcon type={type} />} label={t(`${K}.questionNumber`, { vars: { n: number, type: questionTypeLabel(t, type) } })} />
          <Box sx={{ flex: 1 }} />
          <QuestionTypeSelect index={index} />
          {!isSection && <RhfSwitch control={control} name={`questions.${index}.required`} label={t(`${K}.required`)} />}
          <QuestionCardActions index={index} total={total} onMove={onMove} onDuplicate={onDuplicate} onRemove={onRemove} />
        </Stack>
        <RhfTextField
          control={control}
          name={`questions.${index}.title`}
          label={isSection ? t(`${K}.sectionTitle`) : t(`${K}.questionTitle`)}
          required
          slotProps={{ htmlInput: { 'data-testid': `question-title-${index}`, maxLength: SURVEY_LIMITS.questionTitle } }}
        />
        <RhfTextField
          control={control}
          name={`questions.${index}.description`}
          label={t(`${K}.questionDescription`)}
          multiline
          minRows={1}
          slotProps={{ htmlInput: { 'data-testid': `question-description-${index}`, maxLength: SURVEY_LIMITS.questionDescription } }}
        />
        <Controller
          control={control}
          name={`questions.${index}.image_url`}
          render={({ field }) => (
            <ImageDropField value={field.value} onChange={field.onChange} label={t(`${K}.questionImage`)} folder={IMAGE_FOLDER} testId={`question-image-${index}`} />
          )}
        />
        <QuestionTypeFields index={index} />
      </Stack>
    </Paper>
  );
}
