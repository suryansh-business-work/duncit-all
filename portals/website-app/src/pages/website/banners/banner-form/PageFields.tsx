import { Controller, useWatch, type Control } from 'react-hook-form';
import { Grid, Stack } from '@mui/material';
import { RhfTextField } from '@duncit/forms';
import { BANNER_POSITIONS, PAGE_BANNER_STYLES, WEBSITE_BANNER_LIMITS as L } from '@duncit/forms/schemas';
import { useTranslation } from '@duncit/shell';
import { listMessage, type ListError } from '../../apps/details/app-page-form';
import type { BannerSite } from '../queries';
import type { BannerValues } from './banner.types';
import ImageField from './ImageField';
import OptionSelect from './OptionSelect';
import PagesField from './PagesField';

const F = 'websiteApp.banners.form';

interface Props {
  control: Control<BannerValues>;
  allSites: readonly BannerSite[];
}

/** A page banner: the pages and position it takes, and its words and button or its picture. */
export default function PageFields({ control, allSites }: Readonly<Props>) {
  const { t } = useTranslation();
  const [style, sites] = useWatch({ control, name: ['style', 'sites'] });
  const half = { xs: 12, sm: 6 } as const;

  return (
    <Stack spacing={1}>
      <Controller
        control={control}
        name="pages"
        render={({ field, fieldState }) => <PagesField value={field.value} sites={sites} allSites={allSites} error={listMessage(fieldState.error as ListError)} onChange={field.onChange} />}
      />
      <Grid container spacing={2} sx={{ pt: 1 }}>
        <Grid size={half}>
          <OptionSelect control={control} name="position" label={t(`${F}.position`)} options={BANNER_POSITIONS} copy="websiteApp.banners.position" />
        </Grid>
        <Grid size={half}>
          <OptionSelect control={control} name="style" label={t(`${F}.style`)} options={PAGE_BANNER_STYLES} copy="websiteApp.banners.style" />
        </Grid>
      </Grid>
      {style === 'PLAIN' ? (
        <>
          <RhfTextField control={control} name="heading" label={t(`${F}.heading`)} hint={t(`${F}.headingHint`)} required slotProps={{ htmlInput: { maxLength: L.heading } }} />
          <RhfTextField control={control} name="body" label={t(`${F}.body`)} hint={t(`${F}.bodyHint`)} multiline minRows={2} slotProps={{ htmlInput: { maxLength: L.body } }} />
        </>
      ) : (
        <Grid container spacing={2}>
          {(['image_desktop', 'image_mobile'] as const).map((name) => (
            <Grid key={name} size={half}>
              <Controller
                control={control}
                name={name}
                render={({ field, fieldState }) => (
                  <ImageField label={t(name === 'image_desktop' ? `${F}.imageDesktop` : `${F}.imageMobile`)} value={field.value} error={fieldState.error?.message} onChange={field.onChange} />
                )}
              />
            </Grid>
          ))}
          <Grid size={12}>
            <RhfTextField control={control} name="image_alt" label={t(`${F}.imageAlt`)} hint={t(`${F}.imageAltHint`)} required slotProps={{ htmlInput: { maxLength: L.alt } }} />
          </Grid>
        </Grid>
      )}
      <Grid container spacing={2}>
        <Grid size={half}>
          <RhfTextField control={control} name="link_url" label={t(`${F}.linkUrl`)} hint={t(`${F}.linkUrlHint`)} slotProps={{ htmlInput: { maxLength: L.url } }} />
        </Grid>
        {style === 'PLAIN' && (
          <Grid size={half}>
            <RhfTextField control={control} name="link_label" label={t(`${F}.linkLabel`)} hint={t(`${F}.linkLabelHintPage`)} slotProps={{ htmlInput: { maxLength: L.label } }} />
          </Grid>
        )}
      </Grid>
    </Stack>
  );
}
