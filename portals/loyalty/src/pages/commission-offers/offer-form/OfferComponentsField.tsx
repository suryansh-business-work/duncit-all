import { Controller, type Control } from 'react-hook-form';
import { Checkbox, FormControl, FormControlLabel, FormGroup, FormHelperText, FormLabel } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { componentLabels } from '../labels';
import { COMMISSION_COMPONENTS, type CommissionComponent } from '../queries';
import type { OfferFormValues } from './offer.types';

const LABEL_ID = 'offer-components-label';
const HINT_ID = 'offer-components-hint';

interface Props {
  control: Control<OfferFormValues>;
  disabled: boolean;
}

const toggled = (list: readonly CommissionComponent[], component: CommissionComponent, on: boolean) =>
  on ? [...list, component] : list.filter((item) => item !== component);

/** Which of Duncit's charges the offer reduces. */
export default function OfferComponentsField({ control, disabled }: Readonly<Props>) {
  const { t } = useTranslation();
  const labels = componentLabels(t);
  return (
    <Controller
      control={control}
      name="components"
      render={({ field, fieldState }) => (
        <FormControl error={!!fieldState.error} disabled={disabled} component="fieldset" data-testid="offer-components">
          <FormLabel component="legend" id={LABEL_ID}>
            {t('loyalty.commissionOffers.componentsLabel')}
          </FormLabel>
          <FormGroup row aria-labelledby={LABEL_ID} aria-describedby={HINT_ID}>
            {COMMISSION_COMPONENTS.map((component, index) => (
              <FormControlLabel
                key={component}
                label={labels[component]}
                control={
                  <Checkbox
                    checked={field.value.includes(component)}
                    onChange={(e) => field.onChange(toggled(field.value, component, e.target.checked))}
                    onBlur={field.onBlur}
                    // A failed submit focuses the first box.
                    slotProps={{ input: index === 0 ? { ref: field.ref } : {} }}
                  />
                }
              />
            ))}
          </FormGroup>
          <FormHelperText id={HINT_ID}>{fieldState.error?.message ?? t('loyalty.commissionOffers.componentsHint')}</FormHelperText>
        </FormControl>
      )}
    />
  );
}
