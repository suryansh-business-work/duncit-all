import { Alert, Stack } from '@mui/material';
import { SectionCard } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { labelOf } from '../shared/labels';
import { WARNING_KEY } from './labels';
import type { OverviewFigures } from './queries';

/** What needs somebody's attention. Only people who may read security records are told. */
export default function SecurityWarnings({ warnings }: Readonly<{ warnings: OverviewFigures['warnings'] }>) {
  const { t } = useTranslation();
  return (
    <SectionCard title={t('simulator.warning.title')}>
      {warnings.length > 0 ? (
        <Stack spacing={1}>
          {warnings.map(({ code, count }) => (
            <Alert key={code} severity="warning" data-testid={`simulator-warning-${code}`}>
              {t('simulator.warning.line', { vars: { what: labelOf(WARNING_KEY, code, t), count: String(count) } })}
            </Alert>
          ))}
        </Stack>
      ) : (
        <Alert severity="success">{t('simulator.warning.none')}</Alert>
      )}
    </SectionCard>
  );
}
