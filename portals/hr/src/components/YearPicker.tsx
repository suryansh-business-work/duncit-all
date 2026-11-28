import { Stack, Typography } from '@mui/material';
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import { DuncitIconButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/app-settings';

interface Props {
  year: number;
  onChange: (year: number) => void;
  /** Prefixes the buttons (`-prev`, `-next`) and the year (`-value`). */
  testId: string;
}

/** The year being shown, a year back or forward at a time. */
export default function YearPicker({ year, onChange, testId }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
      <DuncitIconButton aria-label={t('hrOps.common.previousYear')} onClick={() => onChange(year - 1)} data-testid={`${testId}-prev`}>
        <ChevronLeftIcon />
      </DuncitIconButton>
      <Typography variant="subtitle1" component="span" sx={{ fontWeight: 700 }} aria-live="polite" data-testid={`${testId}-value`}>
        {year}
      </Typography>
      <DuncitIconButton aria-label={t('hrOps.common.nextYear')} onClick={() => onChange(year + 1)} data-testid={`${testId}-next`}>
        <ChevronRightIcon />
      </DuncitIconButton>
    </Stack>
  );
}
