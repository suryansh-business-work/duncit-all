import type { ConfirmOptions } from '@duncit/dialogs';
import { isShownChannel, isSocialChannel, type CampaignChannel } from '../channels';
import { actionLabel, type T } from '../labels';
import type { CampaignAction, CampaignRow } from '../queries';

/** Edit and Duplicate open the wizard; everything else is asked about and then done. */
export type ConfirmedAction = Exclude<CampaignAction, 'EDIT' | 'DUPLICATE'>;

interface ActionCopy {
  title: string;
  text: string;
  /** What is said once it is done. */
  done: string;
}

interface Named {
  vars: { name: string };
}

/** A popup and a status are shown, where everything else goes out. */
function launchCopy(t: T, channel: CampaignChannel, named: Named): ActionCopy {
  if (isShownChannel(channel)) {
    return {
      title: t('marketing.campaigns.app.show.launchTitle'),
      text: t('marketing.campaigns.app.show.launchText', named),
      done: t('marketing.campaigns.app.show.started'),
    };
  }
  return {
    title: t('marketing.campaigns.confirm.launchTitle'),
    text: t('marketing.campaigns.confirm.launchText', named),
    done: t('marketing.campaigns.confirm.launchDone'),
  };
}

/** What calling it off means: for people it has not reached, for posts that are not out, and for something nobody has seen yet. */
function cancelText(t: T, channel: CampaignChannel, named: Named): string {
  if (isShownChannel(channel)) return t('marketing.campaigns.app.show.cancelText', named);
  return isSocialChannel(channel) ? t('marketing.campaigns.post.cancelText', named) : t('marketing.campaigns.confirm.cancelText', named);
}

/** What an action does to this campaign, in words. */
function copyOf(t: T, action: ConfirmedAction, { channel, name, stats }: CampaignRow): ActionCopy {
  const vars = { name };
  const left = { vars: { name, n: stats.pending.toLocaleString() }, count: stats.pending };
  const failed = { vars: { name, n: stats.failed.toLocaleString() }, count: stats.failed };
  const posts = isSocialChannel(channel);
  return {
    LAUNCH: launchCopy(t, channel, { vars }),
    PAUSE: {
      title: t('marketing.campaigns.confirm.pauseTitle'),
      text: t('marketing.campaigns.confirm.pauseText', left),
      done: t('marketing.campaigns.confirm.pauseDone'),
    },
    RESUME: {
      title: t('marketing.campaigns.confirm.resumeTitle'),
      text: t('marketing.campaigns.confirm.resumeText', left),
      done: t('marketing.campaigns.confirm.resumeDone'),
    },
    CANCEL: {
      title: t('marketing.campaigns.confirm.cancelTitle'),
      text: cancelText(t, channel, { vars }),
      done: t('marketing.campaigns.confirm.cancelDone'),
    },
    RETRY: {
      title: t('marketing.campaigns.confirm.retryTitle'),
      text: posts ? t('marketing.campaigns.post.retryText', failed) : t('marketing.campaigns.confirm.retryText', failed),
      done: t('marketing.campaigns.confirm.retryDone'),
    },
    END: {
      title: t('marketing.campaigns.confirm.endTitle'),
      text: t('marketing.campaigns.confirm.endText', { vars }),
      done: t('marketing.campaigns.confirm.endDone'),
    },
    DELETE: {
      title: t('marketing.campaigns.confirm.deleteTitle'),
      text: t('marketing.campaigns.confirm.deleteText', { vars }),
      done: t('marketing.campaigns.confirm.deleteDone', { vars }),
    },
  }[action];
}

const DESTRUCTIVE: ReadonlySet<CampaignAction> = new Set<CampaignAction>(['CANCEL', 'END', 'DELETE']);

/** The question asked before an action, and what is said after it. */
export function confirmOf(t: T, action: ConfirmedAction, campaign: CampaignRow): { question: ConfirmOptions; done: string } {
  const { title, text, done } = copyOf(t, action, campaign);
  return {
    question: {
      title,
      message: text,
      confirmLabel: actionLabel(t, action, campaign.channel),
      cancelLabel: t('marketing.campaigns.confirm.goBack'),
      destructive: DESTRUCTIVE.has(action),
    },
    done,
  };
}
