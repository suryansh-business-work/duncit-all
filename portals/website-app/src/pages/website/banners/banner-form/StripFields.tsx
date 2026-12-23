import type { Control } from 'react-hook-form';
import { useWatch } from 'react-hook-form';
import { Alert, Grid, Stack } from '@mui/material';
import { RhfTextField } from '@duncit/forms';
import { MARQUEE_DIRECTIONS, MARQUEE_SPEEDS, STRIP_ANIMATIONS, STRIP_ICONS, WEBSITE_BANNER_LIMITS as L } from '@duncit/forms/schemas';
import { useTranslation } from '@duncit/shell';
import { StripIconGlyph } from '../banner-look';
import type { BannerValues } from './banner.types';
import OptionSelect from './OptionSelect';

const F = 'websiteApp.banners.form';

/** A top strip's offer: its text and icon, its link and terms page, and how it moves. */
export default function StripFields({ control }: Readonly<{ control: Control<BannerValues> }>) {
  const { t } = useTranslation();
  const animation = useWatch({ control, name: 'animation' });
  const half = { xs: 12, sm: 6 } as const;

  return (
    <Stack spacing={1}>
      <RhfTextField
        control={control}
        name="text"
        label={t(`${F}.text`)}
        hint={t(`${F}.textHint`, { vars: { max: L.text } })}
        required
        slotProps={{ htmlInput: { maxLength: L.text } }}
      />
      <Grid container spacing={2}>
        <Grid size={half}>
          <OptionSelect control={control} name="icon" label={t(`${F}.icon`)} options={STRIP_ICONS} copy="websiteApp.banners.icon" adornment={(icon) => <StripIconGlyph icon={icon} />} />
        </Grid>
        <Grid size={half}>
          <OptionSelect control={control} name="animation" label={t(`${F}.animation`)} options={STRIP_ANIMATIONS} copy="websiteApp.banners.animation" />
        </Grid>
        {animation === 'MARQUEE' && (
          <>
            <Grid size={half}>
              <OptionSelect control={control} name="marquee_speed" label={t(`${F}.marqueeSpeed`)} options={MARQUEE_SPEEDS} copy="websiteApp.banners.speed" />
            </Grid>
            <Grid size={half}>
              <OptionSelect control={control} name="marquee_direction" label={t(`${F}.marqueeDirection`)} options={MARQUEE_DIRECTIONS} copy="websiteApp.banners.direction" />
            </Grid>
          </>
        )}
      </Grid>
      {animation !== 'NONE' && <Alert severity="info">{t(`${F}.motionNote`)}</Alert>}
      <Grid container spacing={2}>
        <Grid size={half}>
          <RhfTextField control={control} name="link_url" label={t(`${F}.linkUrl`)} hint={t(`${F}.linkUrlHint`)} slotProps={{ htmlInput: { maxLength: L.url } }} />
        </Grid>
        <Grid size={half}>
          <RhfTextField control={control} name="link_label" label={t(`${F}.linkLabel`)} hint={t(`${F}.linkLabelHintStrip`)} slotProps={{ htmlInput: { maxLength: L.label } }} />
        </Grid>
        <Grid size={half}>
          <RhfTextField control={control} name="terms_url" label={t(`${F}.termsUrl`)} hint={t(`${F}.termsUrlHint`)} slotProps={{ htmlInput: { maxLength: L.url } }} />
        </Grid>
        <Grid size={half}>
          <RhfTextField control={control} name="terms_label" label={t(`${F}.termsLabel`)} hint={t(`${F}.termsLabelHint`)} slotProps={{ htmlInput: { maxLength: L.label } }} />
        </Grid>
      </Grid>
    </Stack>
  );
}
