import type { Types } from 'mongoose';
import { ExpoPushTokenModel, PushSubscriptionModel } from '@modules/engagement/notification/notification.model';
import { promotionalPushOff } from '@modules/content/marketingConsent/pushPreference.service';
import { oneOf } from '@utils/one-of';
import { NOBODY_BY_HAND, standing, type ByHand } from '../campaignByHand';
import { accountsBehind, type CampaignPerson, type IsExcluded } from '../campaignPeople';
import { CAMPAIGN_DEVICES, type CampaignDevice, type SkipReason } from '../campaign.types';
import { askInChunks, heldBy, skipped, type ReachPlan, type Skipped } from './reach.types';

export interface AppReachOptions {
  isExcluded: IsExcluded;
  byHand?: ByHand;
  devices: readonly CampaignDevice[];
}

export interface AppReach extends ReachPlan {
  /** Different accounts in the audience, and the people in it who have none. */
  accounts: number;
  no_account: number;
  /** How many of the people reached each chosen device can push to. */
  push: Record<CampaignDevice, number>;
  /** Reached with no push on a chosen device, or by somebody who switched promotional push off: they see it when they open the app. */
  without_push: number;
}

type DeviceMap = ReadonlyMap<string, ReadonlySet<CampaignDevice>>;

const isDevice = oneOf(CAMPAIGN_DEVICES);

/** The devices each account can be pushed to: the phones that registered, and the mWeb browsers that subscribed. */
export async function pushDevices(ids: readonly Types.ObjectId[]): Promise<DeviceMap> {
  const [phones, browsers] = await Promise.all([
    askInChunks(ids, (chunk) => ExpoPushTokenModel.find({ user_id: { $in: chunk } }).select('user_id platform').lean<{ user_id: Types.ObjectId; platform?: string | null }[]>()),
    askInChunks(ids, (chunk) => PushSubscriptionModel.find({ user_id: { $in: chunk } }).select('user_id').lean<{ user_id: Types.ObjectId }[]>()),
  ]);
  const devices = new Map<string, Set<CampaignDevice>>();
  const add = (id: Types.ObjectId, platform: string) => {
    if (!isDevice(platform)) return;
    const key = id.toHexString();
    devices.set(key, (devices.get(key) ?? new Set<CampaignDevice>()).add(platform));
  };
  for (const phone of phones) add(phone.user_id, (phone.platform ?? '').toUpperCase());
  for (const browser of browsers) add(browser.user_id, 'WEB');
  return devices;
}

/** Whether an account uses one of the chosen devices. One nobody has seen on any counts only when every device is chosen. */
function usesOne(account: CampaignPerson, push: ReadonlySet<CampaignDevice> | undefined, chosen: readonly CampaignDevice[]): boolean {
  const known = new Set<string>([...account.platforms, ...(push ?? [])]);
  return known.size === 0 ? chosen.length === CAMPAIGN_DEVICES.length : chosen.some((device) => known.has(device));
}

/**
 * Who a notification, popup or status reaches: only people with an account, on
 * the devices that were chosen. A lead with no account is never touched.
 */
export async function appPlan(people: readonly CampaignPerson[], { isExcluded, devices, byHand = NOBODY_BY_HAND }: AppReachOptions): Promise<AppReach> {
  const behind = await accountsBehind(people);
  const ids = [...new Set(behind.values())].map((account) => account.id);
  const [push, off] = await Promise.all([pushDevices(ids), promotionalPushOff(ids)]);
  const plan: AppReach = { send: [], skip: [], accounts: 0, no_account: 0, push: { WEB: 0, ANDROID: 0, IOS: 0 }, without_push: 0 };
  const taken = new Set<string>();
  const held = heldBy(people, byHand.isRemoved, (person) => behind.get(person)?.id.toHexString() ?? '');

  const problem = (person: CampaignPerson, account: CampaignPerson, key: string): SkipReason | null => {
    const another = taken.has(key);
    if (!another) plan.accounts += 1;
    taken.add(key);
    if (byHand.isRemoved(person)) return 'REMOVED';
    if (another || held.has(key)) return 'DUPLICATE';
    const reasons = [
      (isExcluded(person) || isExcluded(account)) && 'EXCLUDED',
      !account.active && 'ACCOUNT_INACTIVE',
      !usesOne(account, push.get(key), devices) && 'NO_DEVICE',
    ] as const;
    return standing(reasons, byHand.isForced(person));
  };

  const leave = (row: Skipped) => plan.skip.push(row);
  for (const person of people) {
    const account = behind.get(person);
    if (!account) {
      plan.no_account += 1;
      leave(skipped(person, 'NO_ACCOUNT'));
      continue;
    }
    const key = account.id.toHexString();
    const reason = problem(person, account, key);
    if (reason) {
      leave(skipped(person, reason, key, account.name || person.name));
      continue;
    }
    plan.send.push({ person, address: key, name: account.name || person.name });
    const on = devices.filter((device) => !off.has(key) && push.get(key)?.has(device));
    for (const device of on) plan.push[device] += 1;
    if (on.length === 0) plan.without_push += 1;
  }
  return plan;
}
