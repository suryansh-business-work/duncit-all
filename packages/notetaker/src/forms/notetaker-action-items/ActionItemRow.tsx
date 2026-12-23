import { Controller, type Control } from 'react-hook-form';
import { Checkbox, FormControlLabel, Grid } from '@mui/material';
import DeleteOutlinedIcon from '@mui/icons-material/DeleteOutlined';
import { DuncitIconButton } from '@duncit/buttons';
import { RhfTextField } from '@duncit/forms';
import { useTranslation } from '../../i18n';
import type { NotetakerActionItemsFormValues } from './notetaker-action-items.types';

interface Props {
  control: Control<NotetakerActionItemsFormValues>;
  index: number;
  onRemove: () => void;
}

/** One action item: what, who, by when, and whether it is done. */
export default function ActionItemRow({ control, index, onRemove }: Readonly<Props>) {
  const { t } = useTranslation();
  const n = index + 1;
  return (
    <Grid container spacing={1} sx={{ alignItems: 'flex-start' }} role="group" aria-label={`${t('notetaker.actionItems.text')} ${n}`} data-testid={`notetaker-action-item-${index}`}>
      <Grid size={{ xs: 12, md: 5 }}>
        <RhfTextField control={control} name={`action_items.${index}.text`} required label={t('notetaker.actionItems.text')} multiline fullWidth />
      </Grid>
      <Grid size={{ xs: 6, md: 2 }}>
        <RhfTextField control={control} name={`action_items.${index}.owner`} label={t('notetaker.actionItems.owner')} fullWidth />
      </Grid>
      <Grid size={{ xs: 6, md: 2 }}>
        <RhfTextField control={control} name={`action_items.${index}.due`} label={t('notetaker.actionItems.due')} fullWidth />
      </Grid>
      <Grid size={{ xs: 8, md: 2 }}>
        <Controller
          control={control}
          name={`action_items.${index}.done`}
          render={({ field }) => (
            <FormControlLabel
              control={<Checkbox checked={field.value} onChange={(event) => field.onChange(event.target.checked)} onBlur={field.onBlur} slotProps={{ input: { ref: field.ref } }} />}
              label={t('notetaker.actionItems.done')}
            />
          )}
        />
      </Grid>
      <Grid size={{ xs: 4, md: 1 }}>
        <DuncitIconButton aria-label={t('notetaker.actionItems.remove', { vars: { n } })} onClick={onRemove}>
          <DeleteOutlinedIcon />
        </DuncitIconButton>
      </Grid>
    </Grid>
  );
}
