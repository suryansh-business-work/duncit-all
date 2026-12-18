import { Chip, Stack, Typography } from '@mui/material';
import type { StrategicType } from '@duncit/gql-types';
import { STRATEGIC_TYPE_TAB_KEY, STRATEGIC_TYPES } from '@duncit/utils';
import { useTranslation } from '../i18n';

interface Props {
  value: readonly StrategicType[];
  onChange: (types: StrategicType[]) => void;
}

/** Hosts, venues and communities on or off, for the map and the table together. The last one on stays on. */
export default function TypeFilter({ value, onChange }: Readonly<Props>) {
  const { t } = useTranslation();
  const toggle = (type: StrategicType) => {
    const next = STRATEGIC_TYPES.filter((other) => (other === type ? !value.includes(type) : value.includes(other)));
    if (next.length > 0) onChange(next);
  };
  return (
    <Stack direction="row" role="group" aria-label={t('strategic.results.types')} sx={{ flexWrap: 'wrap', gap: 1, alignItems: 'center' }}>
      <Typography variant="body2" aria-hidden sx={{ color: 'text.secondary' }}>
        {t('strategic.results.types')}
      </Typography>
      {STRATEGIC_TYPES.map((type) => {
        const on = value.includes(type);
        return (
          <Chip
            key={type}
            label={t(STRATEGIC_TYPE_TAB_KEY[type])}
            aria-pressed={on}
            color={on ? 'primary' : 'default'}
            variant={on ? 'filled' : 'outlined'}
            onClick={() => toggle(type)}
            data-testid={`strategic-filter-${type}`}
          />
        );
      })}
    </Stack>
  );
}
