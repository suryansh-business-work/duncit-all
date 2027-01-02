import { useWatch } from 'react-hook-form';
import { Box, Stack } from '@mui/material';
import { RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/shell';
import RhfImageField from '../../../components/form/RhfImageField';
import RhfLinkField from '../../../components/form/RhfLinkField';
import RhfSelect from '../../../components/form/RhfSelect';
import { TWO_COLUMNS } from '../../../lib/layout';
import { POSITION_KEYS, STYLE_KEYS, THEME_KEYS } from '../banner-copy';
import type { BannerFieldsProps } from './StripFields';

/** The pictures of a picture banner, for a wide screen and a phone, in the light and the dark look. */
function PictureFields({ control }: Readonly<Pick<BannerFieldsProps, 'control'>>) {
  const { t } = useTranslation();
  return (
    <>
      <Box sx={TWO_COLUMNS}>
        <RhfImageField control={control} name="image_url" label={t('ecommPortal.form.image')} hint={t('ecommPortal.banners.wholeImage')} required />
        <RhfImageField control={control} name="mobile_image_url" label={t('ecommPortal.homePage.mobileImage')} hint={t('ecommPortal.banners.mobileImageHint')} />
        <RhfImageField control={control} name="dark_image_url" label={t('ecommPortal.form.darkImage')} hint={t('ecommPortal.form.darkImageHint')} />
        <RhfImageField control={control} name="dark_mobile_image_url" label={t('ecommPortal.form.darkMobileImage')} hint={t('ecommPortal.banners.darkMobileImageHint')} />
      </Box>
      <RhfTextField control={control} name="image_alt" label={t('ecommPortal.form.imageAlt')} hint={t('ecommPortal.form.imageAltHint')} required />
    </>
  );
}

/** A page banner: words and a button on a flat fill, or a picture; and where on the page it stands. */
export default function PageBannerFields({ control, linkOptions }: Readonly<BannerFieldsProps>) {
  const { t } = useTranslation();
  const picture = useWatch({ control, name: 'style' }) === 'IMAGE';
  return (
    <Stack spacing={1}>
      <Box sx={TWO_COLUMNS}>
        <RhfSelect control={control} name="style" label={t('ecommPortal.banners.style')} hint={t('ecommPortal.banners.styleHint')} options={STYLE_KEYS} />
        <RhfSelect control={control} name="position" label={t('ecommPortal.banners.position')} hint={t('ecommPortal.banners.positionHint')} options={POSITION_KEYS} />
      </Box>
      {picture ? (
        <PictureFields control={control} />
      ) : (
        <>
          <RhfTextField control={control} name="heading" label={t('ecommPortal.banners.heading')} hint={t('ecommPortal.banners.headingHint')} required />
          <RhfTextField control={control} name="body" label={t('ecommPortal.banners.body')} hint={t('ecommPortal.banners.bodyHint')} multiline minRows={2} />
          <RhfSelect control={control} name="theme" label={t('ecommPortal.banners.theme')} hint={t('ecommPortal.banners.themeHint')} options={THEME_KEYS} />
        </>
      )}
      <Box sx={TWO_COLUMNS}>
        <RhfLinkField control={control} name="link" label={t('ecommPortal.homePage.link')} options={linkOptions} hint={t('ecommPortal.homePage.linkHint')} />
        {!picture && <RhfTextField control={control} name="link_label" label={t('ecommPortal.homePage.ctaLabel')} hint={t('ecommPortal.banners.buttonWordsHint')} />}
      </Box>
    </Stack>
  );
}
