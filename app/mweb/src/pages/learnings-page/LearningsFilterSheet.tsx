import { Chip, Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import {
  TUTORIAL_LANGUAGE_OPTIONS,
  TUTORIAL_SHOW_OPTIONS,
  tutorialSheetFilterCount,
  type TutorialFilters,
} from '@duncit/utils';
import ResponsiveDialog from '../../components/ResponsiveDialog';
import { useTranslation } from '../../i18n/useTranslation';

interface Props {
  open: boolean;
  filters: TutorialFilters;
  onChange: (next: Partial<TutorialFilters>) => void;
  onClose: () => void;
}

interface Choice<T extends string> {
  value: T | '';
  labelKey: string;
}

/** Pill chips on the sheet's surface; the explicit min-height keeps the coarse-pointer 44px rule off a 36px pill. */
const CHIP_SX = { height: 36, minHeight: 36, fontWeight: 600, px: 0.5 } as const;

function ChoiceRow<T extends string>({ label, testId, choices, value, onPick }: Readonly<{ label: string; testId: string; choices: readonly Choice<T>[]; value: T | ''; onPick: (value: T | '') => void }>) {
  const { t } = useTranslation();
  return (
    <Stack spacing={0.75}>
      <Typography variant="overline" component="h3" sx={{ color: 'text.secondary', fontWeight: 600 }}>
        {label}
      </Typography>
      <Stack direction="row" useFlexGap spacing={0.75} role="group" aria-label={label} sx={{ flexWrap: 'wrap' }}>
        {choices.map((choice) => {
          const selected = value === choice.value;
          return (
            <Chip
              key={choice.value || 'all'}
              data-testid={`${testId}-${choice.value || 'all'}`}
              label={t(choice.labelKey)}
              clickable
              color={selected ? 'primary' : 'default'}
              aria-pressed={selected}
              onClick={() => onPick(choice.value)}
              sx={CHIP_SX}
            />
          );
        })}
      </Stack>
    </Stack>
  );
}

/** Language and what to show. Native twin: TutorialFilterSheet. */
export default function LearningsFilterSheet({ open, filters, onChange, onClose }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <ResponsiveDialog
      testId="learnings-filter-sheet"
      open={open}
      onClose={onClose}
      title={t('mweb.tutorials.filtersTitle')}
      maxWidth="xs"
      actions={
        <Stack direction="row" spacing={1} sx={{ width: '100%' }}>
          <DuncitButton
            data-testid="learnings-filter-clear"
            color="inherit"
            disabled={tutorialSheetFilterCount(filters) === 0}
            onClick={() => onChange({ language: '', show: '', focus: '' })}
          >
            {t('mweb.tutorials.clearFilters')}
          </DuncitButton>
          <DuncitButton data-testid="learnings-filter-apply" variant="contained" size="large" onClick={onClose} sx={{ flex: 1 }}>
            {t('mweb.tutorials.showResults')}
          </DuncitButton>
        </Stack>
      }
    >
      <Stack spacing={2}>
        <ChoiceRow
          label={t('mweb.tutorials.languageLabel')}
          testId="learnings-lang"
          choices={[{ value: '', labelKey: 'mweb.tutorials.allTopics' }, ...TUTORIAL_LANGUAGE_OPTIONS]}
          value={filters.language}
          onPick={(language) => onChange({ language, focus: '' })}
        />
        <ChoiceRow
          label={t('mweb.tutorials.showLabel')}
          testId="learnings-show"
          choices={[{ value: '', labelKey: 'mweb.tutorials.showAll' }, ...TUTORIAL_SHOW_OPTIONS]}
          value={filters.show}
          onPick={(show) => onChange({ show, focus: '' })}
        />
      </Stack>
    </ResponsiveDialog>
  );
}
