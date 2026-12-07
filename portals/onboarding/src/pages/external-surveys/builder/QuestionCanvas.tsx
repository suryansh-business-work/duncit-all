import { useState, type DragEvent } from 'react';
import { useFormContext, useFormState, type UseFieldArrayReturn } from 'react-hook-form';
import { Box, FormHelperText, Stack, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import { useTranslation } from '@duncit/app-settings';
import QuestionCard from './QuestionCard';
import { isSurveyDrag, readDrop } from './dnd';
import { SURVEY_LIMITS, copyQuestion, newQuestion, type ExternalSurveyFormValues } from './external-survey.types';

interface Props {
  /** The question list, owned by the form so the palette can add to it too. */
  list: UseFieldArrayReturn<ExternalSurveyFormValues, 'questions'>;
}

const K = 'externalSurveys.builder';

/** The survey's questions in order: drop palette elements in, drag cards to reorder, or use each card's buttons. */
export default function QuestionCanvas({ list }: Readonly<Props>) {
  const { t } = useTranslation();
  const { control, getValues } = useFormContext<ExternalSurveyFormValues>();
  const { fields, insert, move, remove } = list;
  const { errors } = useFormState({ control, name: 'questions' });
  const [overEnd, setOverEnd] = useState(false);
  const full = fields.length >= SURVEY_LIMITS.questions;

  const dropAt = (event: DragEvent, at: number) => {
    const drop = readDrop(event);
    if (!drop) return;
    event.preventDefault();
    if (drop.kind === 'new') {
      if (!full) insert(at, newQuestion(drop.type));
      return;
    }
    const to = Math.min(at, fields.length - 1);
    if (drop.from !== to) move(drop.from, to);
  };

  const duplicate = (index: number) => {
    if (!full) insert(index + 1, copyQuestion(getValues(`questions.${index}`)));
  };

  return (
    <Stack spacing={1.5} component="section" aria-label={t(`${K}.canvasTitle`)}>
      {fields.map((field, index) => (
        <QuestionCard key={field.id} index={index} total={fields.length} onMove={move} onDuplicate={duplicate} onRemove={remove} onDropAt={dropAt} />
      ))}
      {/* eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- drag-and-drop target only; every palette element adds a question at the end by click or Enter (WCAG 2.1.1) */}
      <Box
        role="group"
        aria-label={fields.length ? t(`${K}.dropMore`) : t(`${K}.dropFirst`)}
        onDragOver={(event) => {
          if (!isSurveyDrag(event)) return;
          event.preventDefault();
          setOverEnd(true);
        }}
        onDragLeave={() => setOverEnd(false)}
        onDrop={(event) => {
          setOverEnd(false);
          dropAt(event, fields.length);
        }}
        data-testid="canvas-drop-end"
        sx={{
          border: 2,
          borderStyle: 'dashed',
          borderColor: overEnd ? 'primary.main' : 'divider',
          bgcolor: overEnd ? 'action.hover' : 'transparent',
          borderRadius: 2,
          py: fields.length ? 3 : 8,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 1,
          color: 'text.secondary',
          textAlign: 'center',
        }}
      >
        <AddIcon />
        <Typography variant="body2">{fields.length ? t(`${K}.dropMore`) : t(`${K}.dropFirst`)}</Typography>
        {full && <Typography variant="caption">{t(`${K}.questionsFull`, { vars: { max: SURVEY_LIMITS.questions } })}</Typography>}
      </Box>
      {/* The resolver files a rule on the whole list under the field array's root. */}
      {errors.questions?.root?.message && <FormHelperText error>{errors.questions.root.message}</FormHelperText>}
    </Stack>
  );
}
