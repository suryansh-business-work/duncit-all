import { getUrlConfigs } from '@config/url-configs';
import { logs } from '@observability/log';
import { settingsService } from '@modules/platform/settings/settings.service';
import { inSequence } from '@utils/in-sequence';
import { isDuplicateKeyError } from '@utils/mongo-error';
import { SocialAccountModel } from '../social/social.model';
import { parseLink } from './competitor.links';
import { CompetitorBusinessModel } from './competitor.model';
import { competitorService } from './competitor.service';
import { CompetitorSettingsModel } from './competitor.settings';

/**
 * The first business, so the section does not open on nothing: the app's own
 * name, its website and every account connected in Social Accounts, all read
 * from settings. It is made once; a manager renames it, adds the other
 * businesses, or deletes it, and it does not come back.
 */
async function claim(): Promise<boolean> {
  try {
    await CompetitorSettingsModel.updateOne({ key: 'default', first_business_at: null }, { $set: { first_business_at: new Date() } }, { upsert: true });
    return true;
  } catch (error) {
    // The settings row is there with the date on it: another server, or an earlier day, made it.
    if (isDuplicateKeyError(error)) return false;
    throw error;
  }
}

async function addOwn(businessId: string, input: Record<string, unknown>): Promise<void> {
  try {
    await competitorService.addSource({ business_id: businessId, ...input }, '');
  } catch (error) {
    logs.server.warn('competitors', 'firstBusiness', { error, business_id: businessId });
  }
}

export async function ensureFirstBusiness(): Promise<void> {
  if (await CompetitorBusinessModel.exists({})) return;
  if (!(await claim())) return;
  const [branding, urls, accounts] = await Promise.all([
    settingsService.getBranding(),
    getUrlConfigs(),
    SocialAccountModel.find({ status: 'CONNECTED' }).sort({ platform: 1, _id: 1 }).select('_id').lean(),
  ]);
  const business = await competitorService.saveBusiness(null, { name: branding.app_name }, '');
  if (parseLink(urls.websiteUrl, 'WEBSITE')) await addOwn(business.id, { link: urls.websiteUrl, kind: 'WEBSITE' });
  await inSequence(accounts, ({ _id }) => addOwn(business.id, { social_account_id: String(_id) }));
}
