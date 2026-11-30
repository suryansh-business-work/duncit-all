import { useMemo, useState, type ReactNode } from 'react';
import { Controller, useForm, type Path } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import HowToRegIcon from '@mui/icons-material/HowToReg';
import SaveIcon from '@mui/icons-material/Save';
import ScheduleIcon from '@mui/icons-material/Schedule';
import SendIcon from '@mui/icons-material/Send';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/app-settings';
import { useUserData } from '@duncit/user-context';
import { CHANNEL_PATH, mayPublishPosts, type SocialChannel } from '../../channels';
import { channelLabel, channelSummary } from '../../labels';
import CampaignWizard from '../../wizard/CampaignWizard';
import type { CampaignFormProps } from '../../wizard/CampaignWizardPage';
import DetailsStep from '../../wizard/DetailsStep';
import ReviewStep from '../../wizard/ReviewStep';
import ScheduleFields from '../../wizard/ScheduleFields';
import AccountsStep from '../accounts/AccountsStep';
import { useNetworkAccounts } from '../accounts/useNetworkAccounts';
import PostsStep from '../posts/PostsStep';
import ApprovalCard from '../review/ApprovalCard';
import ReviewPosts from '../review/ReviewPosts';
import { outcomeLabel, outcomeOf, type Outcome } from './outcome';
import { socialCampaignSchema, type SocialCampaignValues } from './social-campaign.types';
import { useSocialLaunch } from './useSocialLaunch';
import { useSocialReview } from './useSocialReview';

interface Props extends CampaignFormProps<SocialCampaignValues> {
  channel: SocialChannel;
}

const ICONS: Readonly<Record<Outcome, ReactNode>> = { DRAFT: <SaveIcon />, APPROVAL: <HowToRegIcon />, NOW: <SendIcon />, BOOKED: <ScheduleIcon /> };

/** A campaign of posts on one network: the accounts, what it is called, the posts, and when they go. */
export default function SocialCampaignForm({ channel, title, initialValues, campaignId }: Readonly<Props>) {
  const { t } = useTranslation();
  const { user } = useUserData();
  const network = useNetworkAccounts(channel);
  const resolver = useMemo(() => zodResolver(socialCampaignSchema(t, channel, network.usable)), [channel, network.usable, t]);
  const { control, trigger, getValues, watch, setError, clearErrors, formState } = useForm<SocialCampaignValues>({ defaultValues: initialValues, resolver, mode: 'onTouched' });
  const values = watch();
  const [draftError, setDraftError] = useState<string | null>(null);
  const { launch, busy, error } = useSocialLaunch({ channel, campaignId, setError });
  const { names, ...review } = useSocialReview(values, network.accounts);

  const always = !mayPublishPosts(user?.roles);
  const needs_approval = always || values.needs_approval;
  const outcome = outcomeOf(values, needs_approval);

  const complete = (...fields: Path<SocialCampaignValues>[]) => trigger(fields, { shouldFocus: true });
  const finish = (as: Outcome) => launch({ values: { ...getValues(), needs_approval }, outcome: as, accounts: names || channelLabel(t, channel) });
  // Posts half written can be kept, as long as the campaign is called something.
  const keepDraft = async () => {
    const keepable = await complete('name', 'description', 'goal');
    setDraftError(keepable ? null : t('marketing.campaigns.social.launch.draftNeeds'));
    if (keepable) await finish('DRAFT');
  };

  return (
    <CampaignWizard
      title={title}
      subtitle={channelSummary(t, channel)}
      backTo={CHANNEL_PATH[channel]}
      openAll={Boolean(campaignId)}
      dirty={formState.isDirty}
      busy={busy}
      errorMessage={error ?? draftError}
      submitLabel={outcomeLabel(t, outcome)}
      submitIcon={ICONS[outcome]}
      onSubmit={() => finish(outcome)}
      renderSecondary={(step) =>
        step === 'posts' && (
          <DuncitButton startIcon={<SaveIcon />} disabled={busy} onClick={keepDraft}>
            {t('marketing.campaigns.schedule.draft')}
          </DuncitButton>
        )
      }
      steps={[
        {
          key: 'accounts',
          label: t('marketing.social.tabAccounts'),
          check: () => complete('account_ids', 'goal'),
          content: <AccountsStep channel={channel} control={control} network={network} onChanged={() => clearErrors('account_ids')} />,
        },
        {
          key: 'details',
          label: t('marketing.campaigns.step.details'),
          check: () => complete('name', 'description'),
          content: <DetailsStep control={control} />,
        },
        {
          key: 'posts',
          label: t('marketing.social.tabPosts'),
          check: () => complete('posts'),
          content: (
            <Controller
              control={control}
              name="posts"
              render={({ field, fieldState }) => (
                <PostsStep
                  channel={channel}
                  value={field.value}
                  onChange={(posts) => {
                    field.onChange(posts);
                    // Whatever was said of the posts was said of the ones before.
                    clearErrors('posts');
                  }}
                  error={fieldState.error?.message}
                />
              )}
            />
          ),
        },
        {
          key: 'review',
          label: t('marketing.campaigns.step.review'),
          check: () => complete('at'),
          content: (
            <ReviewStep {...review} schedule={<ScheduleFields control={control} quiet={false} />}>
              <ApprovalCard control={control} always={always} />
              <ReviewPosts channel={channel} values={values} />
            </ReviewStep>
          ),
        },
      ]}
    />
  );
}
