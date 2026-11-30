import { useState } from 'react';
import { useApolloClient } from '@apollo/client/react';
import { useNavigate } from 'react-router';
import { notifySuccess, useConfirm } from '@duncit/dialogs';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import { parseApiError } from '@duncit/utils';
import { campaignPath, type CampaignChannel } from '../channels';
import { LAUNCH_CAMPAIGN, type CampaignRow } from '../queries';
import { useCampaignNumbers } from '../rates';
import { peopleText } from './audience/check-copy';
import { laterQuestion, nowLabel, nowQuestion, startedText } from './launch-copy';
import { toScheduleInput, type ScheduleValues } from './schema';

interface LaunchArgs {
  name: string;
  /** How many the audience check says get it. */
  reachable: number;
  schedule: Pick<ScheduleValues, 'when' | 'at'>;
  /** Said after the question: what it costs, for a channel that costs something. */
  note?: string;
  /**
   * Writes the campaign down as a draft and answers it. Called again after a
   * refused start, so it must then save over the draft it made before.
   */
  saveDraft: () => Promise<Pick<CampaignRow, 'id'>>;
}

/**
 * The end of every channel's wizard: asks once more, naming how many people get
 * it, writes the campaign down, starts it or books it, and opens its page. It is
 * saved before it is started so that a start the server refuses leaves one draft
 * to try again, however often that is. `onRefused` is told what it refused with,
 * as it was sent and in words.
 */
export function useCampaignLaunch(channel: CampaignChannel, onRefused?: (failure: unknown, message: string) => void) {
  const { t } = useTranslation();
  const client = useApolloClient();
  const navigate = useNavigate();
  const confirm = useConfirm();
  const numbers = useCampaignNumbers();
  const { formatDateTime } = useDateFormat({ timeZoneAware: true });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const ask = ({ name, reachable, schedule, note }: LaunchArgs): Promise<boolean> => {
    const people = peopleText(t, reachable, numbers.count(reachable));
    const later = schedule.when === 'LATER';
    const { title, message } = later ? laterQuestion(t, channel, { name, people, time: formatDateTime(schedule.at) }) : nowQuestion(t, channel, { name, people });
    return confirm({
      title,
      message: note ? `${message} ${note}` : message,
      confirmLabel: later ? t('marketing.campaigns.schedule.later') : nowLabel(t, channel),
      cancelLabel: t('marketing.campaigns.confirm.goBack'),
    });
  };

  const start = async ({ schedule, saveDraft }: LaunchArgs): Promise<string> => {
    const { id } = await saveDraft();
    if (schedule.when !== 'DRAFT') {
      await client.mutate({ mutation: LAUNCH_CAMPAIGN, variables: { channel, id, schedule: toScheduleInput(schedule) } });
    }
    return id;
  };

  const launch = async (args: LaunchArgs): Promise<void> => {
    const { when, at } = args.schedule;
    if (when !== 'DRAFT' && !(await ask(args))) return;
    setBusy(true);
    setError(null);
    try {
      const id = await start(args);
      const done = {
        NOW: startedText(t, channel),
        LATER: t('marketing.campaigns.launch.booked', { vars: { time: formatDateTime(at) } }),
        DRAFT: t('marketing.campaigns.launch.saved'),
      };
      notifySuccess(done[when]);
      navigate(campaignPath(channel, id));
    } catch (failure) {
      const message = parseApiError(failure, t('marketing.campaigns.launch.failed'));
      setError(message);
      onRefused?.(failure, message);
      setBusy(false);
    }
  };

  return { launch, busy, error };
}
