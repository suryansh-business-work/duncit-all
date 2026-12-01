import { Box, Stack, Typography } from '@mui/material';
import { SectionCard } from '@duncit/ui';
import { useTranslation } from '@duncit/shell';
import DetailsLink from '../../overview-dashboard/DetailsLink';
import type { Allowance } from '../queries';
import StateChip from '../shared/StateChip';
import UsageBar from '../shared/UsageBar';

/** The five people who used most this period. */
export default function TopPeople({ people }: Readonly<{ people: readonly Allowance[] }>) {
  const { t } = useTranslation();
  return (
    <SectionCard title={t('ai.limits.overview.top')} action={<DetailsLink to="/limits/people" label={t('ai.limits.overview.allPeople')} />}>
      {people.length === 0 ? (
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {t('ai.limits.overview.nobody')}
        </Typography>
      ) : (
        <Stack component="ul" spacing={2} sx={{ m: 0, p: 0, listStyle: 'none' }}>
          {people.map((row) => (
            <Box component="li" key={row.id}>
              <Stack direction="row" spacing={2} sx={{ justifyContent: 'space-between', alignItems: 'center', pb: 0.5 }}>
                <Typography variant="body2" noWrap title={row.email}>
                  {row.name || row.email || t('ai.limits.unknownPerson')}
                </Typography>
                <StateChip state={row.state} />
              </Stack>
              <UsageBar row={row} />
            </Box>
          ))}
        </Stack>
      )}
    </SectionCard>
  );
}
