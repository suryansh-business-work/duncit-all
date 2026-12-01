import { useController, useFormContext } from 'react-hook-form';
import { MenuItem, TextField } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { PLACEMENT_LABEL } from '../../copy/words';
import { layerAt, placementsFor, triggersAt } from '../../registry';
import type { ComponentDef, ExperienceFormValues, Placement, SiteDef } from '../../types';

interface Props {
  index: number;
  def: ComponentDef;
  /** The chosen websites. */
  sites: readonly SiteDef[];
}

/** Where a component goes: only the places its type has on every chosen website. Its rules follow it there. */
export default function PlacementSelect({ index, def, sites }: Readonly<Props>) {
  const { t } = useTranslation();
  const { control, getValues, setValue } = useFormContext<ExperienceFormValues>();
  const { field, fieldState } = useController({ control, name: `components.${index}.placement` });
  const offered = placementsFor(def, sites);
  const gone = !offered.includes(field.value);

  const move = (placement: Placement) => {
    field.onChange(placement);
    const { trigger, frequency } = getValues(`components.${index}`);
    const triggers = triggersAt(def, placement);
    if (!triggers.includes(trigger)) setValue(`components.${index}.trigger`, triggers[0], { shouldDirty: true });
    if (layerAt(def, placement) !== 'BLOCKING') return;
    // Over the page it can always be closed, and it does not come back with every page.
    setValue(`components.${index}.dismissible`, true, { shouldDirty: true });
    if (frequency === 'EVERY_VISIT') setValue(`components.${index}.frequency`, 'ONCE_PER_SESSION', { shouldDirty: true });
  };
  const hint = gone ? t('marketing.websiteExperience.placementGone') : t('marketing.websiteExperience.placementHint');

  return (
    <TextField
      select
      size="small"
      fullWidth
      label={t('marketing.websiteExperience.place')}
      value={field.value}
      onChange={(event) => move(event.target.value as Placement)}
      onBlur={field.onBlur}
      inputRef={field.ref}
      error={gone || Boolean(fieldState.error)}
      helperText={fieldState.error?.message ?? hint}
    >
      {(gone ? [...offered, field.value] : offered).map((placement) => (
        <MenuItem key={placement} value={placement}>
          {t(PLACEMENT_LABEL[placement])}
        </MenuItem>
      ))}
    </TextField>
  );
}
