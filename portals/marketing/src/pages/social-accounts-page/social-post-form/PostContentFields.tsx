import { Controller, useWatch, type Control, type UseFormSetValue } from 'react-hook-form';
import { RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/app-settings';
import CollaboratorsField from '../../../components/CollaboratorsField';
import type { SocialPlatform } from '../queries';
import InstagramOptionsFields from './InstagramOptionsFields';
import PlatformChecks from './PlatformChecks';
import PostMediaField from './PostMediaField';
import PostOptionsFields from './PostOptionsFields';
import type { SocialPostFormValues } from './social-post.types';

interface Props {
  control: Control<SocialPostFormValues>;
  setValue: UseFormSetValue<SocialPostFormValues>;
  /** The networks the post goes to, in the order picked. */
  platforms: SocialPlatform[];
  /** Said under the text. */
  textHint: string;
  /** The post's type and its captions per network; left out for a post to one network that has neither. */
  withOptions?: boolean;
  /** Instagram's alt text and reel settings; left out where the post does not carry them (a campaign's posts). */
  withInstagramSettings?: boolean;
}

/**
 * What a post says and shows: its text with a count against each network's
 * limit, its media, how it shows, and Instagram's own extras. Shared by the
 * composer and a campaign's posts, so both are held to the same rules.
 */
export default function PostContentFields({ control, setValue, platforms, textHint, withOptions = true, withInstagramSettings = true }: Readonly<Props>) {
  const { t } = useTranslation();
  const [text, media, collaborators, postType, captions] = useWatch({ control, name: ['text', 'media', 'collaborators', 'post_type', 'captions'] });
  // Only Instagram takes collaborators; the field shows, and is sent, only when it is picked.
  const toInstagram = platforms.includes('INSTAGRAM');

  return (
    <>
      <RhfTextField control={control} name="text" label={t('marketing.social.postText')} hint={textHint} multiline minRows={5} maxRows={14} />
      <PlatformChecks
        platforms={platforms}
        text={text}
        captions={captions}
        mediaCount={media.length}
        collaboratorCount={toInstagram ? collaborators.length : 0}
      />
      <PostMediaField control={control} />
      {withOptions && (
        <PostOptionsFields
          control={control}
          platforms={platforms}
          postType={postType}
          hasCaptions={Object.values(captions).some((caption) => caption?.trim())}
          onClearCaptions={() => setValue('captions', {})}
        />
      )}
      {toInstagram && (
        <Controller
          control={control}
          name="collaborators"
          render={({ field, fieldState }) => (
            <CollaboratorsField
              value={field.value}
              onChange={field.onChange}
              onBlur={field.onBlur}
              inputRef={field.ref}
              error={fieldState.error?.message}
              testId="social-post-collaborators"
            />
          )}
        />
      )}
      {toInstagram && withInstagramSettings && <InstagramOptionsFields control={control} postType={postType} media={media} />}
    </>
  );
}
