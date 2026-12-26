import { Avatar, Stack, Typography } from '@mui/material';

import { useStoreSession } from '../../app/providers/SessionProvider';
import { useStoreSettings } from '../../app/providers/StoreSettingsProvider';
import { useStoreT } from '../../i18n';

/**
 * The phone home page's greeting line: the shopper's own pet by name, else the
 * operator's line (Sections > Header & footer). With neither, nothing shows.
 */
export function HomeGreeting() {
  const { t } = useStoreT();
  const { me } = useStoreSession();
  const { home_greeting: operatorGreeting } = useStoreSettings();
  const pet = me?.pet_profile;
  const greeting = pet?.name ? t('ecommStore.home.forPet', { vars: { pet: pet.name } }) : operatorGreeting.trim();
  if (!greeting) return null;
  return (
    <Stack direction="row" sx={{ display: { md: 'none' }, alignItems: 'center', gap: '12px', py: '14px' }}>
      {pet?.photo_url ? <Avatar src={pet.photo_url} alt="" sx={{ width: 40, height: 40 }} /> : null}
      <Typography variant="h3" component="p">
        {greeting}
      </Typography>
    </Stack>
  );
}
