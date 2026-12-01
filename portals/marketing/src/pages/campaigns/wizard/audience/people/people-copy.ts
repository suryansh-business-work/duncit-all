import { personLabel, type T } from '../../../labels';
import type { CampaignAudiencePerson } from '../../../queries';
import type { Move } from './moves';

/** What a person is called where they have no name: where they are written to, or what they are. */
export const personName = (t: T, { name, address, person_type }: Pick<CampaignAudiencePerson, 'name' | 'address' | 'person_type'>): string =>
  name || address || personLabel(t, person_type);

/** What the button says, and what a screen reader hears of it. */
export const moveText = (t: T, move: Move, name: string): { label: string; spoken: string } =>
  ({
    REMOVE: { label: t('marketing.campaigns.audiencePeople.remove'), spoken: t('marketing.campaigns.audiencePeople.removeName', { vars: { name } }) },
    RESTORE: { label: t('marketing.campaigns.audiencePeople.restore'), spoken: t('marketing.campaigns.audiencePeople.restoreName', { vars: { name } }) },
    FORCE: { label: t('marketing.campaigns.audiencePeople.force'), spoken: t('marketing.campaigns.audiencePeople.forceName', { vars: { name } }) },
    UNFORCE: { label: t('marketing.campaigns.audiencePeople.unforce'), spoken: t('marketing.campaigns.audiencePeople.unforceName', { vars: { name } }) },
  })[move];
