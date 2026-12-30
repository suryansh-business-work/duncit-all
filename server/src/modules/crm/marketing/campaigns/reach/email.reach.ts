import { agreedAddresses } from '@modules/content/marketingConsent/agreedAddresses';
import { mailPreferenceService } from '@modules/content/mailPreference/mailPreference.service';
import { latestEmailChecks, type EmailCheck } from '../../crmAudience/crmAudience.lookups';
import { EmailCampaignRecipientModel } from '../../emailCampaignRecipient.model';
import type { ByHand } from '../campaignByHand';
import type { CampaignPerson, IsExcluded } from '../campaignPeople';
import type { CampaignSettings } from '../campaignSettings.model';
import { DAY_MS, type SkipReason } from '../campaign.types';
import { askInChunks, heldBy, skipped, type Planned, type ReachPlan, type Skipped } from './reach.types';

export interface EmailReachOptions {
  isExcluded: IsExcluded;
  byHand: ByHand;
  settings: Pick<CampaignSettings, 'email_cap_count' | 'email_cap_days'> & Partial<Pick<CampaignSettings, 'require_consent'>>;
  /** The campaign being sent: its own messages are not what the limit counts. */
  campaign_id?: string;
}

/** The addresses that already had as many campaign emails as the settings allow. */
async function cappedAddresses(addresses: readonly string[], { settings, campaign_id }: EmailReachOptions): Promise<Set<string>> {
  const { email_cap_count, email_cap_days } = settings;
  if (email_cap_count <= 0) return new Set();
  const since = new Date(Date.now() - email_cap_days * DAY_MS);
  const over = await askInChunks(addresses, (chunk) =>
    EmailCampaignRecipientModel.aggregate<{ _id: string }>([
      { $match: { email: { $in: chunk }, status: 'SENT', sent_at: { $gte: since }, ...(campaign_id ? { campaign_id: { $ne: campaign_id } } : {}) } },
      { $group: { _id: '$email', sent: { $sum: 1 } } },
      { $match: { sent: { $gte: email_cap_count } } },
    ]).exec()
  );
  return new Set(over.map((row) => row._id));
}

/**
 * Where a person is written to.
 * @returns the address, or why there is none
 */
function addressFor(person: CampaignPerson, checks: ReadonlyMap<string, EmailCheck>, { isForced }: ByHand): Planned | SkipReason {
  if (!person.active) return 'ACCOUNT_INACTIVE';
  if (person.emails.length === 0) return 'NO_EMAIL';
  // An account's address was proved when it signed in; a lead's is only as good as its last check.
  const passed = person.emails.find((email) => person.type === 'USER' || checks.get(email.address)?.status !== 'INVALID');
  // Put back by hand, they are written to on the address that failed its check.
  const usable = passed ?? (isForced(person) ? person.emails[0] : undefined);
  return usable ? { person, address: usable.address, name: usable.name || person.name } : 'INVALID_EMAIL';
}

/** The same, for somebody nobody took out and no list leaves out. */
function placeFor(person: CampaignPerson, checks: ReadonlyMap<string, EmailCheck>, { isExcluded }: EmailReachOptions, byHand: ByHand): Planned | SkipReason {
  if (byHand.isRemoved(person)) return 'REMOVED';
  return isExcluded(person) && !byHand.isForced(person) ? 'EXCLUDED' : addressFor(person, checks, byHand);
}

const addressOf = (found: Planned | SkipReason): string => (typeof found === 'string' ? '' : found.address);

/** Who an email to these people reaches: one message per address, and nobody who asked not to get them. */
export async function emailPlan(people: readonly CampaignPerson[], options: EmailReachOptions): Promise<ReachPlan> {
  const anyLead = people.some((person) => person.type !== 'USER');
  const checks = anyLead ? await latestEmailChecks() : new Map<string, EmailCheck>();
  const { byHand } = options;
  const held = heldBy(people, byHand.isRemoved, (person) => addressOf(addressFor(person, checks, byHand)));
  const skip: Skipped[] = [];
  const wanted = new Map<string, Planned>();
  for (const person of people) {
    const found = placeFor(person, checks, options, byHand);
    // The address they would have had, so the row says who it was about.
    if (typeof found === 'string') skip.push(skipped(person, found, person.emails[0]?.address ?? ''));
    else if (wanted.has(found.address) || held.has(found.address)) skip.push(skipped(person, 'DUPLICATE', found.address, found.name));
    else wanted.set(found.address, found);
  }
  const addresses = [...wanted.keys()];
  const [out, capped, agreed] = await Promise.all([
    askInChunks(addresses, async (chunk) => (await mailPreferenceService.allowedRecipients(chunk, 'marketing')).suppressed),
    cappedAddresses(addresses, options),
    options.settings.require_consent ? agreedAddresses('EMAIL', addresses) : null,
  ]);
  const optedOut = new Set(out);
  const send: Planned[] = [];
  for (const planned of wanted.values()) {
    if (optedOut.has(planned.address)) skip.push({ ...planned, reason: 'OPTED_OUT' });
    else if (agreed && !agreed.has(planned.address)) skip.push({ ...planned, reason: 'NO_CONSENT' });
    else if (capped.has(planned.address) && !byHand.isForced(planned.person)) skip.push({ ...planned, reason: 'RECENTLY_MESSAGED' });
    else send.push(planned);
  }
  return { send, skip };
}
