import { Controller, type Control } from 'react-hook-form';
import { Stack, Typography } from '@mui/material';
import { RhfSelect, RhfSwitch, RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/app-settings';
import MediaPickerField from '../../../components/MediaPickerField';
import type { SocialPostMedia, SocialPostType } from '../publish.queries';
import { instagramShape, type InstagramFormValues } from './instagram-options';
import type { SocialPostFormValues } from './social-post.types';

/** Where reel covers are filed, beside the composer's own uploads. */
const FOLDER = '/marketing/social';

/** Each trial choice's Localization key, written out so the translation gate sees it used. */
const TRIAL_LABEL: Record<InstagramFormValues['trial'], string> = {
  '': 'marketing.social.igTrialOff',
  MANUAL: 'marketing.social.igTrialManual',
  SS_PERFORMANCE: 'marketing.social.igTrialAuto',
};

interface Props {
  control: Control<SocialPostFormValues>;
  postType: SocialPostType;
  media: readonly SocialPostMedia[];
}

/**
 * What only Instagram takes: alt text for a post with pictures, and a reel's
 * cover, cover moment, grid sharing, audio name and trial for a post that goes
 * out as a reel. A story takes none of them, so nothing shows for one.
 */
export default function InstagramOptionsFields({ control, postType, media }: Readonly<Props>) {
  const { t } = useTranslation();
  const { pictures, reel } = instagramShape(postType, media);
  if (!pictures && !reel) return null;
  const trialOptions = (Object.keys(TRIAL_LABEL) as InstagramFormValues['trial'][]).map((value) => ({ value, label: t(TRIAL_LABEL[value]) }));

  return (
    <Stack spacing={2} data-testid="social-post-instagram">
      {pictures && (
        <RhfTextField control={control} name="instagram.alt_text" label={t('marketing.social.igAltText')} hint={t('marketing.social.igAltTextHint')} multiline minRows={2} />
      )}
      {reel && (
        <>
          <Typography variant="subtitle2" component="h3">
            {t('marketing.social.igReelSettings')}
          </Typography>
          <Controller
            control={control}
            name="instagram.cover_url"
            render={({ field }) => (
              <MediaPickerField
                label={t('marketing.social.igReelCover')}
                value={field.value}
                onChange={field.onChange}
                folder={FOLDER}
                accept="image/*"
                helperText={t('marketing.social.igReelCoverHint')}
              />
            )}
          />
          <RhfTextField control={control} name="instagram.cover_frame_s" label={t('marketing.social.igCoverFrame')} hint={t('marketing.social.igCoverFrameHint')} type="number" />
          <RhfSwitch control={control} name="instagram.share_to_feed" label={t('marketing.social.igShareToFeed')} hint={t('marketing.social.igShareToFeedHint')} />
          <RhfTextField control={control} name="instagram.audio_name" label={t('marketing.social.igAudioName')} hint={t('marketing.social.igAudioNameHint')} />
          <RhfSelect control={control} name="instagram.trial" label={t('marketing.social.igTrial')} hint={t('marketing.social.igTrialHint')} options={trialOptions} />
        </>
      )}
    </Stack>
  );
}
