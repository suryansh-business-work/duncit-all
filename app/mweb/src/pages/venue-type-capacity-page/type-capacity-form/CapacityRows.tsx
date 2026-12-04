import { useFieldArray, useWatch, type Control, type FieldErrors } from 'react-hook-form';
import { FormHelperText, Stack, Typography } from '@mui/material';
import AddRoundedIcon from '@mui/icons-material/AddRounded';
import DeleteOutlineRoundedIcon from '@mui/icons-material/DeleteOutlineRounded';
import { DuncitButton, DuncitIconButton } from '@duncit/buttons';
import RhfTextField from '../../../forms/components/RhfTextField';
import { requiredLabel } from '../../../forms/components/requiredLabel';
import { useTranslation } from '../../../i18n/useTranslation';
import { capacityTotal, type VenueTypeCapacityValues } from './type-capacity.types';

interface Props {
  control: Control<VenueTypeCapacityValues>;
  errors: FieldErrors<VenueTypeCapacityValues>;
  /** `venueRegistrationConfig.capacity_item_limit`. */
  limit: number;
}

/** The venue's spaces: each a label and how many people it holds, added and removed, with their total. */
export default function CapacityRows({ control, errors, limit }: Readonly<Props>) {
  const { t } = useTranslation();
  const { fields, append, remove } = useFieldArray({ control, name: 'capacity_items' });
  const items = useWatch({ control, name: 'capacity_items' });
  const total = capacityTotal(items);
  const atLimit = fields.length >= limit;
  const listError = errors.capacity_items?.root?.message ?? errors.capacity_items?.message;

  return (
    <Stack spacing={1.5}>
      <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
        <Typography variant="subtitle2" component="p" sx={{ fontWeight: 700 }}>
          {requiredLabel(t('partners.common.capacity'), true)}
        </Typography>
        {total > 0 && (
          <Typography variant="body2" sx={{ color: 'primary.main', fontWeight: 600 }} data-testid="capacity-total">
            {t('partners.venueSetup.capacityTotal', { vars: { total } })}
          </Typography>
        )}
      </Stack>
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
        {t('partners.venueSetup.capacityHint')}
      </Typography>
      {listError && (
        <FormHelperText error data-testid="capacity-list-error">
          {listError}
        </FormHelperText>
      )}
      {fields.map((row, index) => (
        <Stack key={row.id} direction="row" spacing={1} sx={{ alignItems: 'flex-start' }} data-testid={`capacity-item-${index}`}>
          <RhfTextField
            control={control}
            name={`capacity_items.${index}.label`}
            label={t('partners.registerVenuePage.whatIsThisCapacityFor')}
            hint={t('partners.venueSetup.capacityLabelHint')}
            size="small"
            required
            sx={{ flex: 2 }}
          />
          <RhfTextField
            control={control}
            name={`capacity_items.${index}.capacity`}
            label={t('partners.common.capacity')}
            hint={t('partners.venueSetup.capacityValueHint')}
            size="small"
            required
            digitsOnly
            slotProps={{ htmlInput: { inputMode: 'numeric' } }}
            sx={{ flex: 1 }}
          />
          <DuncitIconButton
            aria-label={t('partners.registerVenuePage.removeCapacityEntry')}
            onClick={() => remove(index)}
            data-testid={`capacity-item-${index}-remove`}
            sx={{ mt: 0.5 }}
          >
            <DeleteOutlineRoundedIcon />
          </DuncitIconButton>
        </Stack>
      ))}
      {atLimit && (
        <Typography variant="caption" role="status" sx={{ color: 'text.secondary' }} data-testid="capacity-limit">
          {t('partners.venueSetup.capacityLimit', { vars: { max: limit } })}
        </Typography>
      )}
      <Stack direction="row">
        <DuncitButton
          variant="outlined"
          size="small"
          startIcon={<AddRoundedIcon />}
          onClick={() => append({ label: '', capacity: '' })}
          disabled={atLimit}
          data-testid="capacity-add"
        >
          {t('partners.venueSetup.addCapacity')}
        </DuncitButton>
      </Stack>
    </Stack>
  );
}
