import { isShownChannel, type CampaignChannel } from '../channels';
import type { T } from '../labels';

/** A popup and a status are shown, where everything else is sent: they are started the same way, and spoken of in other words. */

/** Above the choice of when. */
export const whenTitle = (t: T, channel: CampaignChannel | undefined): string =>
  isShownChannel(channel) ? t('marketing.campaigns.app.show.when') : t('marketing.campaigns.schedule.title');

/** Starting it now: the choice, the last button and the answer to the question. */
export const nowLabel = (t: T, channel: CampaignChannel | undefined): string =>
  isShownChannel(channel) ? t('marketing.campaigns.app.show.now') : t('marketing.campaigns.schedule.now');

interface Asked {
  name: string;
  /** How many it reaches, in words. */
  people: string;
}

type Question = Readonly<{ title: string; message: string }>;

/** The last question before it starts. */
export function nowQuestion(t: T, channel: CampaignChannel, { name, people }: Asked): Question {
  const vars = { name, people };
  if (isShownChannel(channel)) return { title: t('marketing.campaigns.app.show.nowTitle', { vars }), message: t('marketing.campaigns.app.show.nowText', { vars }) };
  return { title: t('marketing.campaigns.launch.nowTitle', { vars }), message: t('marketing.campaigns.launch.nowText', { vars }) };
}

/** The last question before it is booked. */
export function laterQuestion(t: T, channel: CampaignChannel, asked: Asked & { time: string }): Question {
  const vars = { ...asked };
  const message = isShownChannel(channel) ? t('marketing.campaigns.app.show.laterText', { vars }) : t('marketing.campaigns.launch.laterText', { vars });
  return { title: t('marketing.campaigns.launch.laterTitle', { vars }), message };
}

/** What is said once it has started. */
export const startedText = (t: T, channel: CampaignChannel): string =>
  isShownChannel(channel) ? t('marketing.campaigns.app.show.started') : t('marketing.campaigns.launch.started');
