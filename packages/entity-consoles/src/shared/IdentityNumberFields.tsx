import { Grid } from '@mui/material';
import { RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/shell';
import type { Control, FieldValues, Path } from 'react-hook-form';

/**
 * The Aadhaar and PAN number inputs a host's and a club admin's editor share.
 * Both forms hold them as `aadhar_number` and `pan_number`.
 */
export default function IdentityNumberFields<T extends FieldValues>({ control }: Readonly<{ control: Control<T> }>) {
  const { t } = useTranslation();

  return (
    <Grid container spacing={1.5}>
      <Grid size={{ xs: 12, md: 6 }}>
        <RhfTextField
          control={control}
          name={'aadhar_number' as Path<T>}
          label={t('directory.hostEditor.aadhaar')}
          size="small"
          hint={t('directory.hostEditor.aadhaarHint')}
        />
      </Grid>
      <Grid size={{ xs: 12, md: 6 }}>
        <RhfTextField
          control={control}
          name={'pan_number' as Path<T>}
          label={t('directory.hostEditor.pan')}
          size="small"
          hint={t('directory.venueEditor.panHint')}
        />
      </Grid>
    </Grid>
  );
}
