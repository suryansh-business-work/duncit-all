import { useMemo, type MutableRefObject, type ReactNode } from 'react';
import { useApolloClient } from '@apollo/client/react';
import { Box, Chip, Stack, Typography } from '@mui/material';
import { DuncitTable, actionsColumn, activeChipColumn, useApolloTableFetch, type DuncitColumn } from '@duncit/table';
import { useTranslation } from '@duncit/app-settings';
import { ONBOARDING_QUESTIONS_TABLE } from './queries';
import { questionKindLabel, questionKindOptions, type OnboardingQuestionRow } from './question-kinds';

interface Props {
  refetchRef: MutableRefObject<(() => void) | null>;
  toolbarActions: ReactNode;
  onEdit: (row: OnboardingQuestionRow) => void;
  onDelete: (row: OnboardingQuestionRow) => void;
}

const getRowId = (row: OnboardingQuestionRow) => row.id;

/** Question, the full answer under it, and its tags: the whole Q&A readable without opening a row. */
const renderQuestion = (row: OnboardingQuestionRow) => (
  <Box sx={{ minWidth: 0, py: 0.75, whiteSpace: 'normal' }}>
    <Typography variant="body2" component="div" sx={{ fontWeight: 600 }}>
      {row.question}
    </Typography>
    <Typography variant="body2" component="div" sx={{ color: 'text.secondary', whiteSpace: 'pre-line' }}>
      {row.answer}
    </Typography>
    {row.tags.length > 0 && (
      <Stack direction="row" spacing={0.5} useFlexGap sx={{ flexWrap: 'wrap', mt: 0.5 }}>
        {row.tags.map((tag) => (
          <Chip key={tag} label={tag} size="small" variant="outlined" />
        ))}
      </Stack>
    )}
  </Box>
);

type Translate = ReturnType<typeof useTranslation>['t'];

/** Built out here so the column holds a plain reference rather than a component redefined each render (S6478). */
const renderKind = (t: Translate) => (row: OnboardingQuestionRow) => <Chip size="small" label={questionKindLabel(row.kind, t)} />;

/** The searchable list of onboarding questions and answers. */
export default function QuestionsTable({ refetchRef, toolbarActions, onEdit, onDelete }: Readonly<Props>) {
  const { t } = useTranslation();
  const client = useApolloClient();
  const fetchRows = useApolloTableFetch<OnboardingQuestionRow>(client, ONBOARDING_QUESTIONS_TABLE, 'onboardingQuestionsTable');

  const columns = useMemo<DuncitColumn<OnboardingQuestionRow>[]>(() => {
    const kinds = questionKindOptions(t);
    return [
      {
        field: 'question',
        headerName: t('onboarding.onboardingQuestions.question'),
        type: 'text',
        flex: 2,
        minWidth: 320,
        cellRenderer: renderQuestion,
        valueGetter: (row) => row.question,
      },
      {
        field: 'kind',
        headerName: t('onboarding.onboardingQuestions.kind'),
        type: 'enum',
        options: kinds,
        minWidth: 140,
        cellRenderer: renderKind(t),
        valueGetter: (row) => questionKindLabel(row.kind, t),
      },
      { field: 'sort_order', headerName: t('onboarding.onboardingQuestions.sort'), type: 'number', width: 90 },
      activeChipColumn<OnboardingQuestionRow>({
        headerName: t('shell.common.status'),
        activeLabel: t('onboarding.onboardingQuestions.active'),
        inactiveLabel: t('onboarding.onboardingQuestions.hidden'),
      }),
      actionsColumn<OnboardingQuestionRow>({ headerName: t('shell.common.actions'), onEdit, onDelete }),
    ];
  }, [onEdit, onDelete, t]);

  return (
    <DuncitTable<OnboardingQuestionRow>
      tableId="onboarding-questions"
      columns={columns}
      fetchRows={fetchRows}
      getRowId={getRowId}
      toolbarActions={toolbarActions}
      emptyText={t('onboarding.onboardingQuestions.empty')}
      defaultSort={{ field: 'sort_order', dir: 'asc' }}
      searchPlaceholder={t('onboarding.onboardingQuestions.searchPlaceholder')}
      refetchRef={refetchRef}
    />
  );
}
