import { Chip, Stack, Typography } from '@mui/material';
import { EM_DASH } from '@duncit/table';
import { useTranslation } from '@duncit/app-settings';
import type { AudienceContactMap } from './types';

/** On the lists page: how many people of a list the mapping added to, and how many nobody has looked at yet. */
export default function MappedCell({ map }: Readonly<{ map?: Pick<AudienceContactMap, 'people' | 'new_people'> }>) {
  const { t } = useTranslation();
  if (!map || map.people === 0) {
    return (
      <Typography variant="body2" component="span" sx={{ color: 'text.secondary' }}>
        {EM_DASH}
      </Typography>
    );
  }
  return (
    <Stack direction="row" spacing={0.5}>
      <Chip size="small" variant="outlined" label={map.people.toLocaleString()} />
      {map.new_people > 0 && <Chip size="small" color="success" label={t('marketing.foundContacts.newCount', { count: map.new_people })} />}
    </Stack>
  );
}
