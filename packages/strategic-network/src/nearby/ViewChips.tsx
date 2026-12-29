import { Chip, Stack, Typography } from '@mui/material';
import { NEARBY_TYPE_TAB_KEY, NEARBY_VIEWS, type NearbyView } from '@duncit/utils';
import { useTranslation } from '../i18n';
import type { NearbyMap } from '../types';

const COUNT_FIELD = { HOST: 'hosts', VENUE: 'venues', CREATOR: 'creators', COMMUNITY: 'communities', ALL: 'total' } as const satisfies Record<NearbyView, keyof NearbyMap>;

interface Props {
  map: NearbyMap;
  value: NearbyView;
  onChange: (view: NearbyView) => void;
}

/** Which kind the table and the map show: one at a time, or everybody, each with how many there are. */
export default function ViewChips({ map, value, onChange }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <Stack direction="row" role="group" aria-label={t('strategic.nearby.views.label')} sx={{ flexWrap: 'wrap', gap: 1, alignItems: 'center' }} data-testid="nearby-views">
      <Typography variant="body2" aria-hidden sx={{ color: 'text.secondary' }}>
        {t('strategic.nearby.views.label')}
      </Typography>
      {NEARBY_VIEWS.map((view) => {
        const on = view === value;
        const label = view === 'ALL' ? t('strategic.nearby.views.all') : t(NEARBY_TYPE_TAB_KEY[view]);
        return (
          <Chip key={view} label={`${label} (${map[COUNT_FIELD[view]]})`} aria-pressed={on} color={on ? 'primary' : 'default'} variant={on ? 'filled' : 'outlined'} onClick={() => onChange(view)} data-testid={`nearby-view-${view}`} />
        );
      })}
    </Stack>
  );
}
