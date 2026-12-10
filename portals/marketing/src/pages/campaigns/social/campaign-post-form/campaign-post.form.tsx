import { useEffect, useMemo } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Stack } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/app-settings';
import { PostContentFields, type SocialPostFormValues } from '../../../social-accounts-page/social-post-form';
import ZonedTimeField from '../../shared/ZonedTimeField';
import { hasPostTypes } from '../posts/post-values';
import { campaignPostSchema, fromPostForm, isWritten, modeOf, toPostForm, type CampaignPostFormProps } from './campaign-post.types';

/**
 * One post of a campaign: what it says and shows, as the composer asks it of any
 * post to this network, and when it goes. What the network would refuse is said
 * while it is written; it can be kept all the same, and finished later.
 */
export default function CampaignPostForm({ channel, initial, onCancel, onKeep }: Readonly<CampaignPostFormProps>) {
  const { t } = useTranslation();
  const platforms = useMemo(() => [channel], [channel]);
  const { control, handleSubmit, setValue, trigger } = useForm<SocialPostFormValues>({
    defaultValues: toPostForm(channel, initial),
    resolver: useMemo(() => zodResolver(campaignPostSchema(t, channel)), [channel, t]),
    mode: 'onChange',
  });

  // One that is opened to be finished says what it lacks; a blank one is left to be written.
  const written = isWritten(initial);
  useEffect(() => {
    if (written) trigger();
  }, [trigger, written]);

  const keep = () => {
    // Half a post can be kept, as the composer keeps a draft.
    setValue('mode', 'DRAFT');
    return handleSubmit((values) => onKeep(fromPostForm(initial, values)))();
  };

  return (
    <form noValidate onSubmit={(event) => event.preventDefault()} data-testid="campaign-post-form">
      <Stack spacing={2} sx={{ pt: 1 }}>
        <PostContentFields
          control={control}
          setValue={setValue}
          platforms={platforms}
          textHint={t('marketing.campaigns.social.posts.textHint')}
          withOptions={hasPostTypes(channel)}
          withInstagramSettings={false}
        />
        <Controller
          control={control}
          name="scheduled_at"
          render={({ field, fieldState }) => (
            <ZonedTimeField
              label={t('marketing.campaigns.social.posts.ownTime')}
              hint={t('marketing.campaigns.social.posts.ownTimeHint')}
              value={field.value}
              onChange={(moment) => {
                setValue('mode', modeOf(moment));
                field.onChange(moment);
              }}
              error={fieldState.error?.message}
            />
          )}
        />
        <Stack direction="row" spacing={1} sx={{ justifyContent: 'flex-end' }}>
          <DuncitButton onClick={onCancel}>{t('shell.common.cancel')}</DuncitButton>
          <DuncitButton variant="contained" onClick={keep}>
            {t('marketing.campaigns.social.posts.keep')}
          </DuncitButton>
        </Stack>
      </Stack>
    </form>
  );
}
