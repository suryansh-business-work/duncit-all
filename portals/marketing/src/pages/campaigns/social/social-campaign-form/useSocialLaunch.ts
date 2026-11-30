import { useRef, useState } from 'react';
import { useApolloClient } from '@apollo/client/react';
import { useNavigate, useSearchParams } from 'react-router';
import type { UseFormSetError } from 'react-hook-form';
import { notifySuccess, useConfirm } from '@duncit/dialogs';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import { firstGraphQLError, parseApiError } from '@duncit/utils';
import { campaignPath, type SocialChannel } from '../../channels';
import type { CampaignRow } from '../../queries';
import { STEP } from '../../wizard/useWizardStep';
import { SAVE_SOCIAL_CAMPAIGN } from '../queries';
import { doneText, firstTime, outcomeLabel, questionOf, type Outcome } from './outcome';
import { toSocialInput, type SocialCampaignValues } from './social-campaign.types';

interface Args {
  channel: SocialChannel;
  /** The stored campaign this changes; none writes a new one. */
  campaignId?: string;
  setError: UseFormSetError<SocialCampaignValues>;
}

interface Launch {
  values: SocialCampaignValues;
  outcome: Outcome;
  /** The accounts it goes out on, by name. */
  accounts: string;
}

/** Where the server's word on a field is shown: the field, and the step it is on. */
const PLACES: Readonly<Record<string, { field: keyof SocialCampaignValues; step: string }>> = {
  account_ids: { field: 'account_ids', step: 'accounts' },
  goal: { field: 'goal', step: 'accounts' },
  name: { field: 'name', step: 'details' },
  description: { field: 'description', step: 'details' },
  posts: { field: 'posts', step: 'posts' },
  schedule: { field: 'at', step: 'review' },
};

/**
 * The end of the wizard: asks once more, saves the campaign and has it published,
 * booked, sent to a reviewer or kept, all in one request, and opens its page. A
 * campaign that could not go out is saved all the same: the refusal names it, so
 * the next try changes that one, and says which field it is about.
 */
export function useSocialLaunch({ channel, campaignId, setError }: Readonly<Args>) {
  const { t } = useTranslation();
  const client = useApolloClient();
  const navigate = useNavigate();
  const confirm = useConfirm();
  const [, setParams] = useSearchParams();
  const { formatDateTime } = useDateFormat({ timeZoneAware: true });
  const savedId = useRef(campaignId);
  const [busy, setBusy] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);

  const save = async ({ values, outcome }: Launch): Promise<string> => {
    const when = outcome === 'DRAFT' ? 'DRAFT' : values.when;
    const { data } = await client.mutate<{ saveSocialCampaign: CampaignRow }>({
      mutation: SAVE_SOCIAL_CAMPAIGN,
      variables: { input: toSocialInput(channel, values, savedId.current, when) },
    });
    if (!data) throw new Error(t('marketing.campaigns.launch.failed'));
    return data.saveSocialCampaign.id;
  };

  const refused = (failure: unknown) => {
    const message = parseApiError(failure, t('marketing.campaigns.launch.failed'));
    const { campaign_id, field } = firstGraphQLError(failure)?.extensions ?? {};
    if (typeof campaign_id === 'string') savedId.current = campaign_id;
    const place = typeof field === 'string' ? PLACES[field] : undefined;
    if (place) {
      setError(place.field, { type: 'server', message });
      setParams((now) => {
        const after = new URLSearchParams(now);
        after.set(STEP, place.step);
        return after;
      });
    }
    setErrorText(message);
    setBusy(false);
  };

  const launch = async (args: Launch): Promise<void> => {
    const { values, outcome, accounts } = args;
    const time = outcome === 'BOOKED' ? formatDateTime(firstTime(values)) : '';
    if (outcome !== 'DRAFT') {
      const question = questionOf(t, outcome, { name: values.name, accounts, posts: values.posts.length, time });
      if (!(await confirm({ ...question, confirmLabel: outcomeLabel(t, outcome), cancelLabel: t('marketing.campaigns.confirm.goBack') }))) return;
    }
    setBusy(true);
    setErrorText(null);
    try {
      const id = await save(args);
      notifySuccess(doneText(t, outcome, time));
      navigate(campaignPath(channel, id));
    } catch (error) {
      refused(error);
    }
  };

  return { launch, busy, error: errorText };
}
