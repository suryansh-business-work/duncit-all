import { Chip, Stack, Typography } from '@mui/material';
import type { PosRegister } from '../pos.types';
import { useVenueSmartCopy } from '../shared/copy';

interface Props {
  registers: readonly PosRegister[];
  registerId: string;
  onPick: (registerId: string) => void;
}

/** "Till" and one chip per register: the phone's till switch, as in the app. */
export default function RegisterChips({ registers, registerId, onPick }: Readonly<Props>) {
  const { t } = useVenueSmartCopy();
  const label = t('venueSmartWebPos.register.label');
  return (
    <Stack spacing={1}>
      <Typography sx={{ fontWeight: 700 }}>{label}</Typography>
      <Stack direction="row" role="group" aria-label={label} sx={{ flexWrap: 'wrap', gap: 1 }}>
        {registers.map((each) => (
          <Chip
            key={each.id}
            label={each.name}
            color={each.id === registerId ? 'primary' : 'default'}
            variant={each.id === registerId ? 'filled' : 'outlined'}
            aria-pressed={each.id === registerId}
            onClick={() => onPick(each.id)}
            data-testid={`pos-register-chip-${each.id}`}
          />
        ))}
      </Stack>
    </Stack>
  );
}
