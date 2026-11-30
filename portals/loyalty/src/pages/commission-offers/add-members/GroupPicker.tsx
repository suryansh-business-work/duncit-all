import { Checkbox, FormControl, FormControlLabel, FormGroup, FormHelperText, FormLabel } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { coinCount } from '../../duncit-coin/queries';
import { groupLabels } from '../labels';
import type { OfferGroup, OfferGroups } from '../queries';

const LABEL_ID = 'offer-groups-label';

interface Props {
  groups: OfferGroups['groups'];
  value: OfferGroup[];
  onChange: (next: OfferGroup[]) => void;
  error?: string;
}

/** The ready-made groups, each with how many hosts or venues it holds right now. */
export default function GroupPicker({ groups, value, onChange, error }: Readonly<Props>) {
  const { t } = useTranslation();
  const labels = groupLabels(t);
  return (
    <FormControl component="fieldset" error={!!error} data-testid="offer-groups">
      <FormLabel component="legend" id={LABEL_ID}>
        {t('loyalty.commissionOffers.groupsLabel')}
      </FormLabel>
      <FormGroup aria-labelledby={LABEL_ID}>
        {groups.map(({ group, count }) => (
          <FormControlLabel
            key={group}
            label={t('loyalty.commissionOffers.groupWithCount', { vars: { group: labels[group], count: coinCount(count) } })}
            control={
              <Checkbox
                checked={value.includes(group)}
                onChange={(e) => onChange(e.target.checked ? [...value, group] : value.filter((item) => item !== group))}
              />
            }
          />
        ))}
      </FormGroup>
      {error && <FormHelperText role="alert">{error}</FormHelperText>}
    </FormControl>
  );
}
