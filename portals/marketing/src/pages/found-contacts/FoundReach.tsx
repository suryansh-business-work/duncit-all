import { Alert, Stack } from '@mui/material';
import { InfoRow } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { foundSourceLabel } from './labels';
import type { AudienceContactMap } from './types';

/** In the audience check: how many are reached only because the mapping found their contact, and where. Nothing when nobody is. */
export default function FoundReach({ found }: Readonly<{ found: AudienceContactMap['sources'] }>) {
  const { t } = useTranslation();
  const total = found.reduce((sum, { count }) => sum + count, 0);
  if (total === 0) return null;
  return (
    <Stack spacing={0.5} data-testid="found-reach">
      <Alert severity="success">{t('marketing.foundContacts.reach', { count: total })}</Alert>
      {found.map(({ source, count }) => (
        <InfoRow key={source} variant="split" label={foundSourceLabel(t, source)} value={count.toLocaleString()} testId={`found-${source}`} />
      ))}
    </Stack>
  );
}
