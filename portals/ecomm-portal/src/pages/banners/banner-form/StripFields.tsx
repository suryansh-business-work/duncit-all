import { useWatch, type Control } from 'react-hook-form';
import { Box, Stack } from '@mui/material';
import { RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/shell';
import RhfLinkField, { type LinkOption } from '../../../components/form/RhfLinkField';
import RhfSelect from '../../../components/form/RhfSelect';
import { TWO_COLUMNS } from '../../../lib/layout';
import { ANIMATION_KEYS, DIRECTION_KEYS, ICON_KEYS, SPEED_KEYS, THEME_KEYS } from '../banner-copy';
import type { BannerValues } from './banner.types';

export interface BannerFieldsProps {
  control: Control<BannerValues>;
  linkOptions: readonly LinkOption[];
}

/** A strip's line, its link and terms, and how it moves. */
export default function StripFields({ control, linkOptions }: Readonly<BannerFieldsProps>) {
  const { t } = useTranslation();
  const animation = useWatch({ control, name: 'animation' });
  return (
    <Stack spacing={1}>
      <RhfTextField control={control} name="text" label={t('ecommPortal.banners.text')} hint={t('ecommPortal.form.maxChars', { vars: { max: 160 } })} required />
      <Box sx={TWO_COLUMNS}>
        <RhfSelect control={control} name="theme" label={t('ecommPortal.banners.theme')} hint={t('ecommPortal.banners.themeHint')} options={THEME_KEYS} />
        <RhfSelect control={control} name="icon" label={t('ecommPortal.form.icon')} hint={t('ecommPortal.banners.iconHint')} options={ICON_KEYS} />
        <RhfLinkField control={control} name="link" label={t('ecommPortal.homePage.link')} options={linkOptions} hint={t('ecommPortal.homePage.linkHint')} />
        <RhfTextField control={control} name="link_label" label={t('ecommPortal.banners.linkLabel')} hint={t('ecommPortal.banners.linkLabelHint')} />
        <RhfLinkField control={control} name="terms_link" label={t('ecommPortal.banners.termsLink')} options={linkOptions} hint={t('ecommPortal.banners.termsHint')} />
        <RhfTextField control={control} name="terms_label" label={t('ecommPortal.banners.termsLabel')} hint={t('ecommPortal.banners.termsLabelHint')} />
        <RhfSelect control={control} name="animation" label={t('ecommPortal.banners.motion')} options={ANIMATION_KEYS} hint={t('ecommPortal.banners.motionHint')} />
        {animation === 'MARQUEE' && <RhfSelect control={control} name="marquee_speed" label={t('ecommPortal.banners.speed')} hint={t('ecommPortal.banners.speedHint')} options={SPEED_KEYS} />}
        {animation === 'MARQUEE' && <RhfSelect control={control} name="marquee_direction" label={t('ecommPortal.banners.direction')} hint={t('ecommPortal.banners.directionHint')} options={DIRECTION_KEYS} />}
      </Box>
    </Stack>
  );
}
