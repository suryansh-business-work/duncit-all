import { Avatar, Box, Chip, Stack, Typography } from '@mui/material';
import PersonIcon from '@mui/icons-material/Person';
import { useTranslation } from '../i18n/useTranslation';
import type { ClubHostRow } from '../types';

type Host = Pick<ClubHostRow, 'user_id' | 'name' | 'photo_url' | 'is_inactive'>;

/** Avatar + name, with an Inactive chip on the hosts who need a call. */
export default function HostIdentity({ host }: Readonly<{ host: Host }>) {
  const { t } = useTranslation();
  return (
    <Stack direction="row" spacing={1.25} sx={{ alignItems: 'center', minWidth: 0 }}>
      <Avatar src={host.photo_url ?? undefined} alt="" sx={{ width: 32, height: 32 }}>
        <PersonIcon fontSize="small" />
      </Avatar>
      <Box sx={{ minWidth: 0 }}>
        <Typography variant="body2" noWrap component="div" sx={{ fontWeight: 900 }}>
          {host.name}
        </Typography>
        {host.is_inactive && (
          <Chip
            size="small"
            color="warning"
            label={t('clubAdmin.hosts.inactiveChip')}
            data-testid={`club-host-inactive-${host.user_id}`}
          />
        )}
      </Box>
    </Stack>
  );
}
