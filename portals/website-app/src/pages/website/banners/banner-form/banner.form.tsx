import { useMemo } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Alert, Checkbox, FormControl, FormControlLabel, FormGroup, FormHelperText, FormLabel, Grid, Stack, TextField, Typography } from '@mui/material';
import SaveIcon from '@mui/icons-material/SaveOutlined';
import { DuncitButton } from '@duncit/buttons';
import { RhfSwitch, RhfTextField } from '@duncit/forms';
import { BANNER_THEMES, WEBSITE_BANNER_LIMITS as L } from '@duncit/forms/schemas';
import { useTranslation } from '@duncit/shell';
import { ThemeSwatch } from '../banner-look';
import type { BannerSite } from '../queries';
import { bannerSchema, type BannerValues } from './banner.types';
import OptionSelect from './OptionSelect';
import PageFields from './PageFields';
import StripFields from './StripFields';

const F = 'websiteApp.banners.form';

interface Props {
  initialValues: BannerValues;
  allSites: readonly BannerSite[];
  submitting: boolean;
  errorMessage: string | null;
  onSubmit: (values: BannerValues) => Promise<void>;
  onCancel: () => void;
}

function Section({ title }: Readonly<{ title: string }>) {
  return (
    <Typography variant="subtitle1" component="h3" sx={{ fontWeight: 600 }}>
      {title}
    </Typography>
  );
}

/** A top strip or a page banner: what it is called and where it runs, what it says, how it looks. */
export default function BannerForm({ initialValues, allSites, submitting, errorMessage, onSubmit, onCancel }: Readonly<Props>) {
  const { t } = useTranslation();
  const schema = useMemo(() => bannerSchema(t), [t]);
  const { control, handleSubmit } = useForm<BannerValues>({ defaultValues: initialValues, resolver: zodResolver(schema), mode: 'onTouched' });
  const strip = initialValues.kind === 'STRIP';
  const half = { xs: 12, sm: 6 } as const;

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate data-testid="banner-form">
      <Stack spacing={2}>
        {errorMessage && <Alert severity="error">{errorMessage}</Alert>}
        <Section title={t(`${F}.sectionBasics`)} />
        <Grid container spacing={2}>
          <Grid size={half}>
            <RhfTextField control={control} name="name" label={t(`${F}.name`)} hint={t(`${F}.nameHint`)} required slotProps={{ htmlInput: { maxLength: L.name } }} />
          </Grid>
          <Grid size={half}>
            <Controller
              control={control}
              name="priority"
              render={({ field: { ref, value, onChange, onBlur }, fieldState }) => (
                <TextField
                  inputRef={ref}
                  type="number"
                  fullWidth
                  label={t(`${F}.priority`)}
                  value={Number.isNaN(value) ? '' : value}
                  onBlur={onBlur}
                  onChange={(event) => onChange(event.target.value === '' ? Number.NaN : Number(event.target.value))}
                  error={!!fieldState.error}
                  helperText={fieldState.error?.message ?? t(`${F}.priorityHint`, { vars: { max: L.priority } })}
                  slotProps={{ htmlInput: { min: 0, max: L.priority, step: 1 } }}
                />
              )}
            />
          </Grid>
        </Grid>
        <Controller
          control={control}
          name="sites"
          render={({ field, fieldState }) => (
            <FormControl error={!!fieldState.error} component="fieldset" variant="standard">
              <FormLabel component="legend">{t(`${F}.sites`)}</FormLabel>
              <FormGroup row>
                {allSites.map(({ site, name }) => (
                  <FormControlLabel
                    key={site}
                    label={name}
                    control={
                      <Checkbox
                        checked={field.value.includes(site)}
                        onChange={(event) => field.onChange(event.target.checked ? [...field.value, site] : field.value.filter((one) => one !== site))}
                      />
                    }
                  />
                ))}
              </FormGroup>
              <FormHelperText>{fieldState.error?.message ?? t(`${F}.sitesHint`)}</FormHelperText>
            </FormControl>
          )}
        />
        <Section title={strip ? t(`${F}.sectionContent`) : t(`${F}.sectionPlace`)} />
        {strip ? <StripFields control={control} /> : <PageFields control={control} allSites={allSites} />}
        <Section title={t(`${F}.sectionLook`)} />
        <Grid container spacing={2}>
          <Grid size={half}>
            <OptionSelect control={control} name="theme" label={t(`${F}.theme`)} options={BANNER_THEMES} copy="websiteApp.banners.theme" adornment={(theme) => <ThemeSwatch theme={theme} />} />
          </Grid>
        </Grid>
        <RhfSwitch control={control} name="dismissible" label={t(`${F}.dismissible`)} hint={t(`${F}.dismissibleHint`)} />
        <RhfSwitch control={control} name="enabled" label={t(`${F}.enabled`)} hint={t(`${F}.enabledHint`)} />
        <Stack direction="row" spacing={1} sx={{ justifyContent: 'flex-end' }}>
          <DuncitButton variant="text" onClick={onCancel}>
            {t('shell.common.cancel')}
          </DuncitButton>
          <DuncitButton type="submit" variant="contained" startIcon={<SaveIcon />} loading={submitting} data-testid="banner-save">
            {t('shell.common.save')}
          </DuncitButton>
        </Stack>
      </Stack>
    </form>
  );
}
