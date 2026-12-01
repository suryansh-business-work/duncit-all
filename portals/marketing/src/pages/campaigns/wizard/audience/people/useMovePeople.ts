import { notifyError, notifySuccess, useConfirm } from '@duncit/dialogs';
import { useTranslation } from '@duncit/app-settings';
import type { CampaignChannel } from '../../../channels';
import { skipReasonLabel } from '../../../labels';
import type { CampaignAudiencePerson } from '../../../queries';
import { useCampaignNumbers } from '../../../rates';
import { MAX_BY_HAND, type AudienceValue } from '../audience';
import { peopleText } from '../check-copy';
import { moveOf, withMoves } from './moves';
import { personName } from './people-copy';

interface Args {
  channel: CampaignChannel;
  value: AudienceValue;
  onChange: (value: AudienceValue) => void;
}

/** How many were picked by hand, either way. */
const mostOf = ({ removed = [], forced = [] }: AudienceValue): number => Math.max(removed.length, forced.length);

/**
 * Takes people out of the audience, or adds them to it. Somebody who was left
 * out is added only once the reader has been told that it may not get to them.
 */
export function useMovePeople({ channel, value, onChange }: Readonly<Args>) {
  const { t } = useTranslation();
  const confirm = useConfirm();
  const numbers = useCampaignNumbers();

  const agreed = (people: readonly CampaignAudiencePerson[]): Promise<boolean> => {
    const only = people.length === 1 ? people[0] : null;
    const said = [t('marketing.campaigns.audiencePeople.forceText')];
    if (only?.reason) said.unshift(t('marketing.campaigns.audiencePeople.forceReason', { vars: { reason: skipReasonLabel(t, only.reason) } }));
    if (channel === 'WHATSAPP') said.push(t('marketing.campaigns.audiencePeople.forceCharge'));
    const who = only ? personName(t, only) : peopleText(t, people.length, numbers.count(people.length));
    return confirm({
      title: t('marketing.campaigns.audiencePeople.forceTitle', { vars: { people: who } }),
      message: said.join(' '),
      confirmLabel: t('marketing.campaigns.audiencePeople.force'),
      cancelLabel: t('marketing.campaigns.confirm.goBack'),
      confirmColor: 'warning',
    });
  };

  /** Whether they were moved: refused by the reader, or one too many, they are not. */
  return async (people: readonly CampaignAudiencePerson[]): Promise<boolean> => {
    const next = withMoves(value, people);
    if (mostOf(next) > MAX_BY_HAND) {
      notifyError(t('marketing.campaigns.audience.tooManyByHand', { vars: { max: MAX_BY_HAND } }));
      return false;
    }
    const forced = people.filter((person) => moveOf(person) === 'FORCE');
    if (forced.length > 0 && !(await agreed(forced))) return false;
    onChange(next);
    const added = forced.length > 0 || people.some((person) => moveOf(person) === 'RESTORE');
    notifySuccess(added ? t('marketing.campaigns.audiencePeople.addedDone') : t('marketing.campaigns.audiencePeople.removedDone'));
    return true;
  };
}
