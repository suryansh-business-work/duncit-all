import { List, ListItemButton, ListItemIcon, ListItemText, Paper, Typography } from '@mui/material';
import type { ExternalQuestionType } from '@duncit/gql-types';
import { useTranslation } from '@duncit/app-settings';
import { QUESTION_TYPES, questionTypeLabel } from '../labels';
import { startNewDrag } from './dnd';
import { QuestionTypeIcon } from './QuestionTypeIcon';

interface Props {
  /** Click or Enter on an element adds it at the end — the keyboard way in. */
  onAdd: (type: ExternalQuestionType) => void;
}

/** "Drag elements into your survey": every question type, draggable onto the canvas or added with a click. */
export default function QuestionPalette({ onAdd }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <Paper variant="outlined" sx={{ p: 1.5, position: { lg: 'sticky' }, top: { lg: 16 } }}>
      <Typography variant="subtitle2" component="h2" sx={{ fontWeight: 700 }}>
        {t('externalSurveys.builder.paletteTitle')}
      </Typography>
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
        {t('externalSurveys.builder.paletteHint')}
      </Typography>
      <List dense aria-label={t('externalSurveys.builder.paletteTitle')}>
        {QUESTION_TYPES.map((type) => (
          <ListItemButton
            key={type}
            draggable
            onDragStart={(event) => startNewDrag(event, type)}
            onClick={() => onAdd(type)}
            data-testid={`palette-${type}`}
            sx={{ borderRadius: 1, cursor: 'grab', mb: 0.5, border: 1, borderColor: 'divider' }}
          >
            <ListItemIcon sx={{ minWidth: 32 }}>
              <QuestionTypeIcon type={type} />
            </ListItemIcon>
            <ListItemText primary={questionTypeLabel(t, type)} />
          </ListItemButton>
        ))}
      </List>
    </Paper>
  );
}
